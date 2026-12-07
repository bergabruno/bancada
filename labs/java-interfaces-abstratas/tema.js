/* Tema: interfaces e classes abstratas para iniciantes. Interface como contrato, implementar várias × herdar uma,
   default/static (JDK 8) e private (JDK 9) em interface, conflito de defaults e X.super.m(), classe abstrata
   (estado, construtor, método abstrato), programar para a interface, interface funcional e lambda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Projeto fictício "Avisos": App.main cria um canal e entrega para Alerta, que chama canal.enviar("estoque baixo").
 Cada ciclo do palco = compilar o projeto inteiro (javac *.java) e, se compilou, disparar um aviso.
 - cliente: tipo que Alerta usa para guardar o canal (classe concreta EmailNotificador × interface Notificador).
 - canal: o que o main entrega ao Alerta (Email, SMS ou uma lambda).
 - contrato: como a interface Notificador evoluiu (prioridade() abstrato, implementado ou default).
 - sms: SmsNotificador também implementa Auditavel, que tem um default formatar(String) igual ao de Notificador.
 - base: Email e SMS herdam da classe abstrata CanalBase (estado enviados + enviar() comum) ou cada um se vira.
 Propriedade a preservar: o projeto compila e todo aviso é entregue E contado (enviados++), e trocar o canal
 no main não obriga a editar Alerta.
 Tudo determinístico. Erros de compilação conferidos com javac do OpenJDK 21 (o código mostrado em configText
 foi compilado e executado em todas as combinações dos controles). */
const CANAL=['new EmailNotificador()','new SmsNotificador()','lambda msg -> …'];
const CANAL_C=['Email','SMS','lambda'];
const CONTR=['só enviar(msg)','+ prioridade() abstrato, sem implementar','+ prioridade() abstrato, implementado','+ default prioridade()'];
const SMS=['só o papel de Notificador','+ Auditavel, sem resolver','+ Auditavel, resolve com super'];

/* erros de compilação previstos para a configuração (mensagens do javac 21, resumidas) */
function erros(c){const e=[];
 if(c.contrato===1){
  e.push({arq:'EmailNotificador.java',no:'email',msg:'EmailNotificador is not abstract and does not override abstract method prioridade() in Notificador'});
  e.push({arq:'SmsNotificador.java',no:'sms',msg:'SmsNotificador is not abstract and does not override abstract method prioridade() in Notificador'})}
 /* javac mostra um erro de estrutura por classe: com prioridade() faltando, o conflito só aparece no build seguinte */
 if(c.sms===1&&c.contrato!==1)e.push({arq:'SmsNotificador.java',no:'sms',msg:c.base?'types Auditavel and Notificador are incompatible;\n  class SmsNotificador inherits unrelated defaults for formatar(String) from types Auditavel and Notificador':'types Notificador and Auditavel are incompatible;\n  class SmsNotificador inherits unrelated defaults for formatar(String) from types Notificador and Auditavel'});
 if(c.cliente===0&&c.canal===1)e.push({arq:'App.java',no:'alerta',msg:'incompatible types: SmsNotificador cannot be converted to EmailNotificador'});
 if(c.cliente===0&&c.canal===2)e.push({arq:'App.java',no:'lambda',msg:'incompatible types: EmailNotificador is not a functional interface'});
 if(c.cliente===1&&c.canal===2&&(c.contrato===1||c.contrato===2))e.push({arq:'App.java',no:'lambda',msg:'incompatible types: Notificador is not a functional interface\n    multiple non-overriding abstract methods found in interface Notificador'});
 return e}
/* o aviso entregue é contado? CanalBase conta para todos; sem ela, só o Email conta (o SMS foi escrito sem); lambda não tem estado */
function conta(c){return c.canal===2?false:c.base?true:c.canal===0}
function saida(c){const f=c.canal===1&&c.sms===2?'[audit] ':'[aviso] ';
 return c.canal===2?'teste: estoque baixo':(c.canal===0?'email: ':'sms: ')+f+'estoque baixo'}

function ciclo(P){const c=P.cfg,s=P.s,seq=s.seq,S=s;
 if(c.cliente!==s.cliAnt){s.cliAnt=c.cliente;s.canais=[]}
 const er=erros(c);s.busy=true;
 const fim=()=>{if(P.s!==S)return;s.busy=false};
 if(er.length){
  P.send('main','javac','fail',()=>{if(P.s!==S)return;
   s.last={er,ok:false};P.flash('javac','alert');er.forEach(x=>P.flash(x.no,'alert'));
   seq.build=0;seq.ent=0;seq.ok=0;
   P.count('erro');P.win('av','fail');P.log('erro de compilação',{erros:er.length,primeiro:er[0].arq});fim()});
  return}
 P.send('main','javac','ok',()=>{if(P.s!==S)return;seq.build++;
  const dst=CANAL_C[c.canal]==='Email'?'email':c.canal===1?'sms':'lambda';const cont=conta(c);const tk=cont?'ok':'mid';
  const entrega=()=>{if(P.s!==S)return;
   s.last={er:[],ok:true,cont};seq.ent++;seq.ok=cont?seq.ok+1:0;
   if(!s.canais.includes(c.canal))s.canais.push(c.canal);
   if(cont){s.enviados++;P.count('ok')}else P.count('semConta');
   P.win('av',cont?'ok':'mid');P.log(cont?'entregue e contado':'entregue sem contagem',{canal:CANAL_C[c.canal],saida:saida(c)});fim()};
  const desce=()=>{
   if(c.canal===2)P.send('iface','lambda',tk,entrega);
   else if(c.base)P.send('iface','base','ok',()=>P.send('base',dst,tk,entrega));
   else P.send('iface',dst,tk,entrega)};
  P.send('main','alerta','ok',()=>{
   if(c.cliente===0)P.send('alerta','email',tk,entrega);
   else P.send('alerta','iface','ok',desce)})})}

const palco={
 nodes:[
  {id:'main',label:'App.main',x:.1,y:.16},{id:'alerta',label:'Alerta',x:.36,y:.16},{id:'iface',label:'Notificador',x:.62,y:.16},{id:'audit',label:'Auditavel',x:.88,y:.16},
  {id:'javac',label:'javac',x:.1,y:.5},{id:'base',label:'CanalBase',x:.62,y:.5},
  {id:'email',label:'Email',x:.36,y:.84},{id:'sms',label:'SMS',x:.62,y:.84},{id:'lambda',label:'lambda',x:.88,y:.84}],
 edges:[{from:'main',to:'javac'},{from:'main',to:'alerta'},
  {from:'alerta',to:'iface',show:c=>c.cliente===1},
  {from:'alerta',to:'email',show:c=>c.cliente===0},
  {from:'iface',to:'base',show:c=>c.base},
  {from:'base',to:'email',show:c=>c.base},{from:'base',to:'sms',show:c=>c.base},
  {from:'iface',to:'email',bend:.12,show:c=>!c.base},{from:'iface',to:'sms',bend:-.25,show:c=>!c.base},
  {from:'iface',to:'lambda'},
  {from:'audit',to:'sms',dash:true,show:c=>c.sms>0}],
 defaults:{cliente:1,canal:0,contrato:0,sms:0,base:true},
 controls:[
  {type:'range',key:'cliente',label:'Alerta guarda o canal como',min:0,max:1,fmt:v=>v?'Notificador (interface)':'EmailNotificador (classe)'},
  {type:'range',key:'canal',label:'O main entrega ao Alerta',min:0,max:2,fmt:v=>CANAL[v]},
  {type:'range',key:'contrato',label:'Interface Notificador',min:0,max:3,fmt:v=>CONTR[v]},
  {type:'range',key:'sms',label:'SmsNotificador',min:0,max:2,fmt:v=>SMS[v]},
  {type:'toggle',key:'base',label:'Email e SMS',onTxt:'extends CanalBase (abstrata)',offTxt:'cada classe por conta própria'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Alerta preso ao Email',cfg:{cliente:0,canal:1}},
  {label:'Abstrato novo',cfg:{contrato:1}},
  {label:'Dois defaults',cfg:{canal:1,sms:1}},
  {label:'Sem classe base',cfg:{canal:1,base:false}},
  {label:'Lambda sem função única',cfg:{canal:2,contrato:2}}],
 counters:[
  {key:'ok',label:'Avisos contados'},
  {key:'semConta',label:'Sem contagem',tone:'mid'},
  {key:'erro',label:'Builds com erro',tone:'fail'}],
 windows:[{key:'av',label:'Últimos ciclos',size:12}],
 legend:[['ok','compilou; aviso entregue e contado'],['mid','entregue, mas ninguém contou (sem estado comum)'],['fail','erro de compilação: nada roda']],
 configNome:'projeto Avisos (simulação, JDK 21)',
 init(P){return {busy:false,last:null,enviados:0,cliAnt:P.cfg.cliente,canais:[],seq:{build:0,ent:0,ok:0}}},
 tick(P){if(!P.s.busy)P.every('ciclo',.6,()=>{if(!P.s.busy)ciclo(P)})},
 paint(P){const c=P.cfg,s=P.s,er=erros(c),em=x=>er.some(e=>e.no===x);
  P.node('main',{st:'on',sub:'cria '+CANAL_C[c.canal]});
  P.node('javac',{st:er.length?'alert':'on',sub:er.length?er.length+(er.length>1?' erros':' erro'):'compilou'});
  P.node('alerta',{st:em('alerta')?'alert':c.cliente?'on':'mid',sub:c.cliente?'via interface':'preso a Email'});
  P.node('iface',{st:c.contrato===1||(c.canal===2&&c.contrato===2)?'alert':'on',sub:['1 abstrato','2 abstratos','2 abstratos','1 abs+default'][c.contrato]});
  P.node('audit',{st:c.sms===0?'off':c.sms===1?'alert':'on',sub:['não usada','conflito','resolvido'][c.sms]});
  P.node('base',{st:c.base?'on':'off',sub:c.base?'enviados: '+s.enviados:'não existe'});
  const imp=(id,k)=>{if(em(id))return {st:'alert',sub:id==='lambda'?'não compila':'erro'};
   if(c.canal!==k)return {st:'off',sub:'não usada'};
   return conta(c)?{st:'on',sub:'entregue'}:{st:'mid',sub:'sem contagem'}};
  P.node('email',imp('email',0));P.node('sms',imp('sms',1));P.node('lambda',imp('lambda',2))},
 configText(c){const L=[],F=n=>L.push('// ===== '+n),a=(...x)=>L.push(...x);
  F('Notificador.java');
  a('interface Notificador {','    void enviar(String msg);                 // abstrato: o QUE fazer');
  if(c.contrato===1||c.contrato===2)a('    int prioridade();                        // abstrato novo');
  if(c.contrato===3)a('    default int prioridade() { return 1; }   // default (JDK 8)');
  a('    default String formatar(String msg) {    // default (JDK 8)','        return prefixo() + msg;','    }',
    '    private String prefixo() { return "[aviso] "; }  // private (JDK 9)',
    '    static boolean valido(String msg) {      // static (JDK 8)','        return msg != null && !msg.isBlank();','    }','}');
  if(c.sms>0){F('Auditavel.java');a('interface Auditavel {','    default String formatar(String msg) { return "[audit] " + msg; }','}')}
  const prio=n=>{if(c.contrato===2)a('    @Override','    public int prioridade() { return '+n+'; }')};
  const res=()=>{if(c.sms===2)a('    @Override','    public String formatar(String msg) {','        return Auditavel.super.formatar(msg);  // escolhe um','    }')};
  if(c.base){
   F('CanalBase.java');
   a('abstract class CanalBase implements Notificador {','    private int enviados;                    // estado','    private final String nome;',
     '    protected CanalBase(String nome) { this.nome = nome; }','    @Override',
     '    public final void enviar(String msg) {   // comportamento comum','        if (!Notificador.valido(msg)) return;',
     '        entregar(nome + ": " + formatar(msg));','        enviados++;','    }',
     '    protected abstract void entregar(String texto);  // cada canal decide','    public int enviados() { return enviados; }','}');
   F('EmailNotificador.java');
   a('class EmailNotificador extends CanalBase {','    EmailNotificador() { super("email"); }','    @Override',
     '    protected void entregar(String texto) { System.out.println(texto); }');prio(1);a('}');
   F('SmsNotificador.java');
   a('class SmsNotificador extends CanalBase'+(c.sms?' implements Auditavel':'')+' {','    SmsNotificador() { super("sms"); }','    @Override',
     '    protected void entregar(String texto) { System.out.println(texto); }');prio(2);res();a('}');
  }else{
   F('EmailNotificador.java');
   a('class EmailNotificador implements Notificador {','    private int enviados;','    @Override','    public void enviar(String msg) {',
     '        if (!Notificador.valido(msg)) return;','        System.out.println("email: " + formatar(msg));','        enviados++;','    }');prio(1);a('}');
   F('SmsNotificador.java');
   a('class SmsNotificador implements Notificador'+(c.sms?', Auditavel':'')+' {','    @Override','    public void enviar(String msg) {  // cópia: esqueceu de contar',
     '        System.out.println("sms: " + formatar(msg));','    }');prio(2);res();a('}');
  }
  F('Alerta.java');
  const T=c.cliente?'Notificador':'EmailNotificador';
  a('class Alerta {','    private final '+T+' canal;','    Alerta('+T+' canal) { this.canal = canal; }','    void disparar(String msg) { canal.enviar(msg); }','}');
  F('App.java');
  a('public class App {','    public static void main(String[] args) {',
    '        Alerta alerta = new Alerta('+(c.canal===2?'msg -> System.out.println("teste: " + msg)':CANAL[c.canal])+');',
    '        alerta.disparar("estoque baixo");','    }','}');
  a('// ===== resultado','// $ javac *.java && java App');
  const er=erros(c);
  if(er.length)er.forEach(e=>a('// '+e.arq+': error: '+e.msg.split('\n').join('\n// ')));
  else a('// '+saida(c)+(conta(c)?'':'   (entregue, mas enviados não mudou)'));
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[],er=erros(c);
  if(er.length){
   t.push(`<b>O projeto não compila</b> (${er.length} erro${er.length>1?'s':''}), então nenhum aviso sai. Erro de compilação é barato: aparece antes de qualquer usuário.`);
   if(c.contrato===1)t.push('A interface ganhou um <b>método abstrato novo</b>, <code>prioridade()</code>: toda classe concreta que a implementa passa a dever esse método.');
   if(c.sms===1)t.push('<code>SmsNotificador</code> herda <b>dois defaults</b> <code>formatar(String)</code>, um de cada interface. O compilador não escolhe sozinho: a classe precisa sobrescrever.'+(c.contrato===1?' (Por enquanto o javac só mostra o primeiro erro do SMS; o conflito aparece quando prioridade() for resolvido.)':''));
   if(c.cliente===0&&c.canal===1)t.push('<code>Alerta</code> exige um <b>EmailNotificador</b>. Um SmsNotificador também é Notificador, mas não é EmailNotificador: o cliente está preso à classe concreta.');
   if(c.canal===2&&c.cliente===0)t.push('Lambda só existe para <b>interface funcional</b>. <code>EmailNotificador</code> é classe.');
   if(c.canal===2&&c.cliente===1&&(c.contrato===1||c.contrato===2))t.push('Com dois métodos abstratos, <code>Notificador</code> <b>deixou de ser interface funcional</b>: a lambda não sabe qual método seria.');
  }else{
   t.push(c.cliente?'<code>Alerta</code> conhece só a <b>interface</b>: qualquer canal que a implemente serve, sem editar Alerta.':'<code>Alerta</code> guarda um <b>EmailNotificador</b>: funciona, mas só com Email. Trocar de canal exige editar Alerta.');
   if(c.contrato===3)t.push('<code>prioridade()</code> entrou como <b>default</b>: as classes antigas continuam compilando e herdam o valor padrão.');
   if(c.contrato===2)t.push('<code>prioridade()</code> é abstrato e cada classe o implementou.');
   if(c.sms===2&&c.canal===1)t.push('O conflito de defaults foi resolvido: o SMS sobrescreve <code>formatar</code> e escolhe <code>Auditavel.super.formatar(msg)</code>.');
   if(c.canal===2)t.push('A <b>lambda</b> implementa o único método abstrato, <code>enviar</code>. Ótima para algo curto (um teste, um canal falso), mas não herda o estado de CanalBase: ninguém conta.');
   else if(!conta(c))t.push('Sem a classe abstrata, cada canal repetiu o código de validar e contar, e o <b>SMS esqueceu a contagem</b>: o aviso sai, mas <code>enviados</code> não muda. Interface não guarda estado; classe abstrata guarda.');
   else if(c.base)t.push(`<code>CanalBase</code> guarda o <b>estado</b> (<code>enviados = ${s.enviados}</code>) e o passo comum (validar, formatar, contar); cada canal só implementa <code>entregar</code>.`);
  }
  if(P.c.semConta)t.push(`Já foram <b>${P.c.semConta}</b> aviso(s) entregue(s) sem contagem.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'java-interfaces-abstratas',titulo:'Interfaces e classes abstratas',curto:'Interfaces',alvo:4,
premissa:'Nível assumido: iniciante. Você já escreveu classes com campos, construtor e métodos, sabe o que é <code>new</code>, <code>extends</code> e sobrescrever um método (<code>@Override</code>). Estado em dez/2026: JDK 25 é a LTS mais recente; todo o código e as mensagens de erro foram conferidos com OpenJDK 21. O projeto “Avisos” é fictício.',
palco,
inicio:{titulo:'Interface diz o que fazer. Classe diz como.',
 lead:'Uma <b>interface</b> é um contrato: uma lista de métodos que quem a implementa promete ter. Quem usa o objeto (o <b>cliente</b>) conversa com o contrato e não precisa saber qual classe está do outro lado. Uma <b>classe abstrata</b> é uma classe incompleta: pode guardar estado e código comum, mas deixa alguns métodos para as subclasses. As duas servem para trocar implementações sem reescrever quem usa; a diferença está em estado, herança e em quanto acoplam.',
 pontos:[['Contrato, não implementação','<code>interface Notificador { void enviar(String msg); }</code> diz <b>o que</b> um notificador faz. <code>EmailNotificador</code> e <code>SmsNotificador</code> dizem <b>como</b>. Quem implementa precisa ter todos os métodos abstratos, senão não compila.'],
  ['Várias interfaces, uma classe-mãe','Uma classe pode <code>implements</code> várias interfaces, mas só pode <code>extends</code> uma classe. Por isso interface é o jeito de dizer “este objeto também sabe fazer X” sem gastar a única herança.'],
  ['Programe para a interface','<code>List&lt;String&gt; itens = new ArrayList&lt;&gt;()</code> e <code>Alerta(Notificador canal)</code>: declare pelo contrato, crie pela classe. Trocar a implementação passa a ser mudar uma linha, não o cliente.'],
  ['Interface evolui com default','Desde o JDK 8 a interface pode ter métodos <b>default</b> (com corpo) e <b>static</b>; desde o JDK 9, <b>private</b>. Um método abstrato novo quebra todas as classes que implementam; um default, não. Dois defaults iguais vindos de interfaces diferentes viram conflito, resolvido com <code>Interface.super.metodo()</code>.'],
  ['Classe abstrata: estado + passo comum','Tem campos, construtor e métodos prontos, e deixa métodos <code>abstract</code> para as filhas. Não dá para fazer <code>new</code> dela. Use quando as implementações compartilham estado ou um algoritmo; uma interface não guarda estado de instância.']]},
labIntro:'Cada ciclo é um build do projeto Avisos (javac em todos os arquivos) e, se compilou, um aviso disparado pelo Alerta. A propriedade a preservar: o projeto compila, todo aviso é entregue e contado em <code>enviados</code>, e trocar o canal no main não obriga a editar Alerta. Abra “Configuração” para ver o código de cada arquivo e o resultado.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'Alerta guarda o canal como Notificador (a interface). O main entrega um EmailNotificador, que herda de CanalBase: a classe abstrata valida, formata, chama entregar e conta o envio.',olhe:'tokens azuis passando por Notificador e CanalBase; “Avisos contados” sobe.',foco:['alerta','iface','base','email']},
 {titulo:'Cliente preso à classe',cfg:{cliente:0,canal:1},texto:'Alerta foi escrito com EmailNotificador no tipo do campo e do construtor. O time decide mandar por SMS: SmsNotificador também é um Notificador, mas não é um EmailNotificador. O build quebra no main, e o conserto exige mexer em Alerta.',olhe:'javac em alerta; Alerta “preso a Email”; “Builds com erro” sobe.',foco:['main','alerta','javac']},
 {titulo:'A interface ganhou um método',cfg:{contrato:1},texto:'Alguém acrescenta int prioridade(); ao Notificador. Método abstrato novo é uma promessa nova: Email e SMS não a cumprem e deixam de compilar. Em biblioteca usada por outros times, isso quebra código que você nem vê.',olhe:'Notificador, Email e SMS em alerta; nenhum aviso sai.',foco:['iface','email','sms']},
 {titulo:'Default evolui sem quebrar',cfg:{contrato:3},texto:'Mesma necessidade, outro caminho: default int prioridade() { return 1; }. As classes antigas herdam o corpo pronto e continuam compilando. Quem quiser outro valor sobrescreve.',olhe:'Notificador “1 abs+default”; tokens azuis de novo.',foco:['iface']},
 {titulo:'Dois defaults com o mesmo nome',cfg:{canal:1,sms:1},texto:'SmsNotificador passa a implementar também Auditavel, que tem o seu próprio default formatar(String). Agora a classe herda dois corpos para o mesmo método. O Java não escolhe por ordem: é erro de compilação até a classe sobrescrever e decidir (Auditavel.super.formatar(msg), por exemplo).',olhe:'Auditavel e SMS em alerta: “conflito”.',foco:['audit','sms']},
 {titulo:'Sem classe abstrata, o código se repete',cfg:{canal:1,base:false},texto:'Sem CanalBase, cada canal implementa a interface direto e repete validação e contagem. O SMS, escrito depois, esqueceu de contar: o aviso sai, mas enviados não muda. Interface não tem campo de instância; estado compartilhado pede classe (abstrata).',olhe:'token violeta; SMS “sem contagem”; contador violeta sobe.',foco:['iface','sms','base']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é uma interface','<p>Um tipo que declara métodos sem dizer como eles funcionam (métodos <b>abstratos</b>). Uma classe que diz <code>implements Notificador</code> promete ter cada um deles, <b>públicos</b>. Em troca, um objeto dela pode ser guardado em uma variável do tipo <code>Notificador</code>.</p><p>Métodos de interface sem corpo são implicitamente <code>public abstract</code>; campos de interface são implicitamente <code>public static final</code> (constantes). Interface não tem campo de instância nem construtor, e não dá para fazer <code>new Notificador()</code>.</p>'],
  ['O que é uma classe abstrata','<p>Uma classe marcada com <code>abstract</code>: pode ter campos, construtores, métodos prontos e métodos <code>abstract</code> (sem corpo). Não pode ser instanciada; serve de base para subclasses, que precisam implementar os métodos abstratos (ou ser abstratas também). O construtor dela roda quando a subclasse chama <code>super(…)</code>.</p>'],
  ['Pré-requisitos','<p>Classes, objetos, construtores, <code>extends</code>, <code>@Override</code> e a ideia de polimorfismo (uma variável do tipo da mãe guardando um objeto da filha): os labs “Classes e objetos do zero” e “Encapsulamento, herança e polimorfismo”. Herança frágil e composição são tratadas lá; aqui o foco é o contrato.</p>'],
  ['O que este lab não ensina','<p>Generics a fundo, a API de coleções, streams e todos os detalhes de sealed classes e records (veja “Java moderno”). Padrões de projeto como Strategy e Template Method aparecem só pelo nome: estão no lab “Design patterns”.</p>'],
  ['Propriedade a preservar','<p><b>O projeto compila, todo aviso é entregue e contado, e trocar o canal não obriga a mexer em quem usa.</b> No palco: javac verde, “Avisos contados” subindo e Alerta “via interface”.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo recompila o projeto inteiro e dispara um aviso; “entregar” é só um <code>println</code>. A contagem existe no código (<code>enviados</code>), mas ninguém a imprime: o palco mostra o valor. O código de cada configuração (botão Configuração) foi compilado e executado com o JDK 21.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Interface × classe abstrata',head:['','Interface','Classe abstrata'],rows:[
  ['Quantas uma classe pode usar','Várias: <code>implements A, B, C</code>','Uma só: <code>extends Base</code>'],
  ['Campos','Só constantes (<code>public static final</code>)','Qualquer campo, inclusive estado privado por objeto'],
  ['Construtor','Não tem','Tem; a subclasse chama com <code>super(…)</code>'],
  ['Métodos com corpo','<code>default</code> e <code>static</code> (JDK 8), <code>private</code> (JDK 9)','Qualquer método, com qualquer visibilidade'],
  ['Visibilidade dos abstratos','Sempre públicos','<code>public</code>, <code>protected</code> ou de pacote'],
  ['<code>new</code>','Não (mas lambda ou classe anônima, sim)','Não (só das subclasses concretas)'],
  ['Lambda','Sim, se for interface funcional (um só método abstrato)','Não']],
  nota:'Os dois não se excluem. Um desenho comum é: interface como tipo público (<code>Notificador</code>) e uma classe abstrata que a implementa para reaproveitar código (<code>CanalBase</code>). A JDK faz isso com <code>List</code> e <code>AbstractList</code>.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Classe concreta direto (sem abstração)','Existe uma única implementação e nada indica outra; código pequeno; protótipo.','Já há (ou vai haver logo) duas implementações, ou você precisa de um dublê em teste.','Menos arquivos e menos indireção; trocar depois exige editar todos os clientes que citam a classe.'],
   ['Interface','Vários jeitos de fazer a mesma coisa (canais, armazenamentos, regras); classes sem parentesco precisam do mesmo papel; você quer trocar em teste.','A “interface” teria só uma implementação para sempre e só espelha a classe (abstração por via das dúvidas).','Cliente desacoplado e várias por classe; não guarda estado, e mudar o contrato atinge todos que implementam.'],
   ['Classe abstrata','As implementações compartilham estado ou um algoritmo com passos fixos (validar, formatar, contar) e só um passo varia.','As classes não têm nada em comum além do papel, ou já precisam herdar de outra classe.','Reaproveita código e estado; gasta a única herança e acopla a filha aos detalhes da mãe.'],
   ['Interface + classe abstrata base','Contrato público estável e várias implementações que repetem código.','Projeto pequeno: duas camadas para um caso só.','Flexível e sem repetição; mais tipos para entender.'],
   ['Interface funcional + lambda','O comportamento é um único método curto (comparar, filtrar, notificar em teste).','O objeto precisa de estado, de vários métodos ou de nome e documentação próprios.','Pouco código; sem estado e sem nome no stack trace além de <code>lambda$…</code>.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Método abstrato novo quebra quem implementa','<p>Toda classe concreta que implementa a interface deixa de compilar: <code>X is not abstract and does not override abstract method m() in Notificador</code>. Se a interface é usada por outros projetos, você quebra código que não controla. <b>Mitigação:</b> acrescente como <code>default</code> com um comportamento seguro, ou crie uma interface nova.</p>'],
   ['Default não é herança de estado','<p>Um <code>default</code> só enxerga os outros métodos da interface e constantes: não tem campo de instância para guardar nada. Querer “contar envios” dentro da interface não funciona. <b>Mitigação:</b> estado vai para uma classe (abstrata ou não).</p>'],
   ['Conflito de defaults','<p>Se duas interfaces sem parentesco trazem o mesmo default, a classe não compila (<code>inherits unrelated defaults</code>) até sobrescrever o método. Dentro da sobrescrita, <code>Auditavel.super.formatar(msg)</code> chama o default de uma delas, mas só de uma interface que a classe implementa <b>diretamente</b>.</p>'],
   ['Herança frágil','<p>Classe abstrata acopla: mudar um método comum da mãe muda o comportamento de todas as filhas, inclusive as que você não testou. E a filha não pode herdar de mais ninguém. <b>Mitigação:</b> mantenha a mãe pequena, marque como <code>final</code> o que as filhas não devem mudar (como <code>enviar</code> em CanalBase).</p>'],
   ['Abstração prematura','<p>Criar <code>NotificadorService</code> + <code>NotificadorServiceImpl</code> para uma única implementação, “por via das dúvidas”, custa navegação e arquivos sem ganhar troca nenhuma. Extrair uma interface depois, quando a segunda implementação aparecer, costuma ser barato.</p>'],
   ['O contrato não garante tudo','<p><code>List.of("a")</code> e <code>new ArrayList&lt;&gt;()</code> são ambos <code>List</code>, mas <code>add</code> em <code>List.of(…)</code> lança <code>UnsupportedOperationException</code> (a documentação de <code>List</code> marca <code>add</code> como operação opcional). Trocar implementação sem mexer no cliente só é seguro se a nova cumpre o que o cliente usa.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual escolha resolve sem custo à toa?',itens:[
   ['Pagamentos por cartão, boleto e Pix: cada um processa de um jeito, e o checkout não deveria saber qual é.','Interface (<code>Pagamento</code>)','Mesmo papel, implementações diferentes; o checkout fala com o contrato.'],
   ['Três relatórios que sempre fazem: abrir arquivo, escrever cabeçalho, escrever corpo (muda), fechar e contar linhas.','Classe abstrata com o passo que varia como <code>abstract</code>','Algoritmo fixo e estado comum (contador); só o corpo muda.'],
   ['Uma classe <code>Calculadora</code> usada em um só lugar, sem planos de outra versão.','Classe concreta, sem interface','Abstração sem segunda implementação só acrescenta arquivo.'],
   ['Ordenar uma lista de produtos por preço.','Lambda para <code>Comparator</code> (interface funcional)','Um único método curto: <code>(a, b) -&gt; Double.compare(a.preco(), b.preco())</code>.'],
   ['Uma interface publicada para outros times precisa de um método novo.','<code>default</code> com comportamento seguro','Abstrato novo quebraria todas as implementações que você não controla.'],
   ['<code>Robo</code> já <code>extends Maquina</code> e agora também precisa “ser notificável”.','Interface (<code>implements Notificavel</code>)','A única herança de classe já foi usada.']]}]},
 {tipo:'acordeao',titulo:'Regras que o compilador cobra',itens:[
  ['Implementar é obrigatório e público','<p>Classe concreta que implementa uma interface precisa de todos os métodos abstratos, e com visibilidade <code>public</code>. Sem <code>public</code>: <code>attempting to assign weaker access privileges; was public</code>.</p>'],
  ['Não dá para instanciar','<p><code>new Notificador()</code> e <code>new CanalBase()</code> dão <code>is abstract; cannot be instantiated</code>. Dá para criar uma subclasse, uma classe anônima ou, se for interface funcional, uma lambda.</p>'],
  ['A classe vence','<p>Se a classe (ou uma classe-mãe) declara o método, essa versão vence qualquer default de interface. Defaults só entram quando ninguém na hierarquia de classes declarou o método.</p>'],
  ['Default não pode ser equals, hashCode nem toString','<p><code>default String toString()</code> em interface não compila (<code>overrides a member of java.lang.Object</code>): esses métodos sempre viriam da classe.</p>'],
  ['static de interface se chama pela interface','<p><code>Notificador.valido(msg)</code> funciona. <code>SmsNotificador.valido(msg)</code> não acha o método (static de interface não é herdado), e <code>canal.valido(msg)</code> dá <code>illegal static interface method call</code>.</p>'],
  ['Sealed: limitar quem implementa','<p>Desde o JDK 17 (JEP 409), <code>sealed interface Forma permits Circulo, Quadrado</code> fecha a lista de implementações. Útil quando as variantes são conhecidas e você quer que o compilador cheque um <code>switch</code> sobre elas. O lab “Java moderno” trata disso.</p>']]}],

passosCfg:{},
passos:[
 {titulo:'Interface como contrato',intro:'O que a interface promete e o que a classe precisa cumprir.',passos:[
  {t:'Declarar o contrato',d:'O método sem corpo diz o que o notificador faz, não como. É public abstract mesmo sem escrever.',code:'interface Notificador {\n    void enviar(String msg);\n}',foco:['iface']},
  {t:'Implementar',d:'implements é a promessa. A classe precisa ter enviar, público, com a mesma assinatura.',code:'class EmailNotificador implements Notificador {\n    @Override\n    public void enviar(String msg) {\n        System.out.println("email: " + msg);\n    }\n}',cfg:{base:false},caminho:['iface','email'],foco:['email']},
  {t:'Esquecer um método não compila',d:'Se a interface ganha um método abstrato e a classe não o implementa, o erro aparece na classe.',code:'interface Notificador {\n    void enviar(String msg);\n    int prioridade();\n}\n\n$ javac *.java\nEmailNotificador.java: error: EmailNotificador is not abstract and does not override abstract method prioridade() in Notificador',cfg:{contrato:1},tipo:'fail',foco:['iface','email','sms']},
  {t:'Interface não tem new',d:'Ela não tem implementação para executar. Crie uma classe que a implemente.',code:'Notificador n = new Notificador();\n// error: Notificador is abstract; cannot be instantiated\n\nNotificador n = new EmailNotificador();   // ok',foco:['iface']},
  {t:'Várias interfaces, uma classe-mãe',d:'implements aceita uma lista; extends aceita uma classe só.',code:'class SmsNotificador implements Notificador, Auditavel { … }   // ok\n\nclass C extends A, B { }\n// error: \'{\' expected',foco:['sms','audit']}]},
 {titulo:'Programar para a interface',intro:'Declare pelo contrato, crie pela classe.',passos:[
  {t:'O cliente conhece só o contrato',d:'Alerta guarda um Notificador. Ele chama enviar sem saber qual classe vai responder: isso é polimorfismo.',code:'class Alerta {\n    private final Notificador canal;\n    Alerta(Notificador canal) { this.canal = canal; }\n    void disparar(String msg) { canal.enviar(msg); }\n}',caminho:['main','alerta','iface'],foco:['alerta','iface']},
  {t:'Trocar é mudar uma linha',d:'Quem escolhe a implementação é o main. Alerta não muda.',code:'new Alerta(new EmailNotificador()).disparar("estoque baixo");\nnew Alerta(new SmsNotificador()).disparar("estoque baixo");',cfg:{canal:1},caminho:['main','alerta','iface','base','sms'],foco:['main','sms']},
  {t:'Cliente preso à classe concreta',d:'Com EmailNotificador no tipo, o SMS não entra. O erro aponta o main, mas o conserto está em Alerta.',code:'class Alerta {\n    private final EmailNotificador canal;\n    Alerta(EmailNotificador canal) { this.canal = canal; }\n    …\n}\n\nnew Alerta(new SmsNotificador());\n// App.java: error: incompatible types: SmsNotificador cannot be converted to EmailNotificador',cfg:{cliente:0,canal:1},tipo:'fail',foco:['alerta','javac']},
  {t:'O mesmo vale para List',d:'Parâmetro ArrayList recusa LinkedList e List.of. Parâmetro List aceita todas.',code:'import java.util.*;\n\npublic class Listas {\n    static int total(List<String> itens) { return itens.size(); }\n\n    public static void main(String[] args) {\n        List<String> a = new ArrayList<>(List.of("x", "y"));\n        List<String> b = new LinkedList<>(a);\n        System.out.println(total(a) + total(b) + total(List.of("z")));  // 5\n    }\n}\n\n// com  static int total(ArrayList<String> itens)  as três chamadas são recusadas:\n// error: incompatible types: List<String> cannot be converted to ArrayList<String>',foco:['alerta']},
  {t:'Mesmo contrato, garantias diferentes',d:'List.of devolve uma lista imutável. add compila (está no contrato), mas falha ao executar.',code:'List<String> fixa = List.of("x");\nfixa.add("y");\n// Exception in thread "main" java.lang.UnsupportedOperationException',tipo:'fail',foco:['iface']}]},
 {titulo:'Evoluir a interface',intro:'default e static (JDK 8), private (JDK 9) e o conflito de defaults.',passos:[
  {t:'default: método com corpo',d:'As classes herdam o corpo e continuam compilando. Quem quiser outro comportamento sobrescreve.',code:'interface Notificador {\n    void enviar(String msg);\n    default int prioridade() { return 1; }\n}',cfg:{contrato:3},foco:['iface']},
  {t:'private: ajudante interno',d:'Desde o JDK 9, a interface pode ter métodos private para não repetir código entre defaults. Quem implementa não os vê.',code:'default String formatar(String msg) {\n    return prefixo() + msg;\n}\nprivate String prefixo() { return "[aviso] "; }',foco:['iface']},
  {t:'static: utilitário do contrato',d:'Chamado pelo nome da interface; não é herdado pelas classes.',code:'static boolean valido(String msg) {\n    return msg != null && !msg.isBlank();\n}\n\nNotificador.valido("oi");      // true\nSmsNotificador.valido("oi");   // error: cannot find symbol',foco:['iface']},
  {t:'Dois defaults iguais: erro',d:'A classe herda formatar de Notificador e de Auditavel. O compilador exige uma decisão.',code:'interface Auditavel {\n    default String formatar(String msg) { return "[audit] " + msg; }\n}\nclass SmsNotificador implements Notificador, Auditavel { … }\n\n// error: types Notificador and Auditavel are incompatible;\n//   class SmsNotificador inherits unrelated defaults for formatar(String) from types Notificador and Auditavel',cfg:{canal:1,sms:1,base:false},tipo:'fail',foco:['audit','sms']},
  {t:'Resolver com Interface.super',d:'Sobrescreva e escolha. X.super.m() chama o default da interface X; X precisa estar no implements da própria classe.',code:'class SmsNotificador implements Notificador, Auditavel {\n    @Override\n    public String formatar(String msg) {\n        return Auditavel.super.formatar(msg);\n    }\n    …\n}',cfg:{canal:1,sms:2},caminho:['audit','sms'],foco:['audit','sms']}]},
 {titulo:'Classe abstrata',intro:'Estado comum, construtor e um passo que cada filha decide.',passos:[
  {t:'Estado e passo comum na mãe',d:'CanalBase guarda enviados e o nome, valida e formata. O método abstrato entregar é o único buraco.',code:'abstract class CanalBase implements Notificador {\n    private int enviados;\n    private final String nome;\n    protected CanalBase(String nome) { this.nome = nome; }\n    @Override\n    public final void enviar(String msg) {\n        if (!Notificador.valido(msg)) return;\n        entregar(nome + ": " + formatar(msg));\n        enviados++;\n    }\n    protected abstract void entregar(String texto);\n}',caminho:['iface','base'],foco:['base']},
  {t:'A filha preenche o buraco',d:'O construtor da filha chama super("sms"). Ela só implementa entregar.',code:'class SmsNotificador extends CanalBase {\n    SmsNotificador() { super("sms"); }\n    @Override\n    protected void entregar(String texto) { System.out.println(texto); }\n}',cfg:{canal:1},caminho:['base','sms'],foco:['sms']},
  {t:'final protege o passo comum',d:'enviar é final: nenhuma filha consegue pular a validação ou a contagem.',code:'class Espertinho extends CanalBase {\n    Espertinho() { super("x"); }\n    protected void entregar(String t) { }\n    public void enviar(String msg) { }   // error: enviar(String) in Espertinho cannot override enviar(String) in CanalBase\n}                                        //   overridden method is final',foco:['base']},
  {t:'Sem a mãe, cada um repete',d:'Sem CanalBase, o SMS reimplementou enviar e esqueceu de contar. Nada quebra no build; o erro é silencioso.',cfg:{canal:1,base:false},tipo:'fail',caminho:['iface','sms'],foco:['sms']},
  {t:'Abstrata também não tem new',d:'Ela está incompleta: entregar não tem corpo.',code:'new CanalBase("x");\n// error: CanalBase is abstract; cannot be instantiated',foco:['base']}]},
 {titulo:'Interface funcional e lambda',intro:'Um método abstrato só: dá para escrever o objeto como uma função.',passos:[
  {t:'Um único método abstrato',d:'Notificador tem só enviar como abstrato (defaults e static não contam). Então uma lambda pode implementá-lo.',code:'Notificador teste = msg -> System.out.println("teste: " + msg);\nteste.enviar("estoque baixo");   // teste: estoque baixo',cfg:{canal:2},caminho:['main','alerta','iface','lambda'],foco:['lambda']},
  {t:'Dois abstratos: não é funcional',d:'Com prioridade() abstrato, a lambda não sabe qual método seria.',code:'// error: incompatible types: Notificador is not a functional interface\n//     multiple non-overriding abstract methods found in interface Notificador',cfg:{canal:2,contrato:2},tipo:'fail',foco:['iface','lambda']},
  {t:'@FunctionalInterface trava a regra',d:'A anotação é opcional, mas faz o compilador recusar um segundo método abstrato na própria interface.',code:'@FunctionalInterface\ninterface Notificador {\n    void enviar(String msg);\n    int prioridade();\n}\n// error: Unexpected @FunctionalInterface annotation\n//   Notificador is not a functional interface',foco:['iface']},
  {t:'A JDK está cheia delas',d:'Comparator, Runnable, Predicate, Function: todas interfaces funcionais.',code:'List<String> nomes = new ArrayList<>(List.of("Bia", "Ana", "Caio"));\nnomes.sort((a, b) -> a.compareTo(b));\nSystem.out.println(nomes);   // [Ana, Bia, Caio]',foco:['lambda']}]}],

cenarios:[
 Q('Alerta guarda o canal como <code>Notificador</code>, o main entrega um <code>EmailNotificador</code> que herda de CanalBase. O que acontece?',['Erro: Alerta pede Notificador e recebeu EmailNotificador','Compila; cada aviso é entregue e contado','Compila, mas o aviso não é contado'],1,'EmailNotificador é um Notificador (implementa via CanalBase). CanalBase.enviar conta cada envio.',{titulo:'Caminho feliz',situacao:'Cliente pela interface, canal Email com classe base.',skill:'programar',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} aviso(s) entregue(s) e contado(s); enviados = ${P.s.enviados}.`,erros:['Achar que o tipo da variável precisa ser igual à classe do objeto.']}),
 Q('Alerta guarda <code>EmailNotificador</code>. O main passa a entregar <code>new SmsNotificador()</code>. O que acontece?',['Funciona: os dois implementam Notificador','Erro de compilação no main: SmsNotificador não é EmailNotificador','Compila e lança ClassCastException ao rodar'],1,'O tipo pedido é a classe concreta EmailNotificador. Ser Notificador não basta; o javac recusa antes de rodar.',{titulo:'Cliente preso à classe',situacao:'Campo e construtor de Alerta com o tipo concreto.',skill:'programar',setup:{cliente:0,canal:1},rotulo:'preso a Email',ate:P=>(P.c.erro||0)>=2,tempo:10,resultado:P=>`${P.c.erro||0} build(s) com erro: incompatible types: SmsNotificador cannot be converted to EmailNotificador.`,erros:['Achar que o erro aparece só em tempo de execução.','Achar que “ambos implementam a interface” basta quando o parâmetro é a classe.']}),
 Q('Alguém acrescenta <code>int prioridade();</code> (sem corpo) ao Notificador. Email e SMS não foram mexidos. E agora?',['Nada muda: quem não usa prioridade ignora','Email e SMS deixam de compilar','Compila; prioridade() devolve 0'],1,'Método abstrato novo é obrigação nova para toda classe concreta que implementa a interface.',{titulo:'Abstrato novo',situacao:'A interface ganhou um método sem corpo.',skill:'contrato',setup:{contrato:1},rotulo:'abstrato novo',ate:P=>(P.c.erro||0)>=2,tempo:10,resultado:P=>`${P.c.erro||0} build(s) com erro: EmailNotificador e SmsNotificador não implementam prioridade().`,erros:['Achar que método não usado não precisa existir.','Achar que interface tem valor padrão para métodos abstratos.']}),
 Q('Em vez disso, entra <code>default int prioridade() { return 1; }</code>. As classes continuam sem mencionar prioridade. E agora?',['Compila; as duas herdam prioridade() = 1','Erro: as classes precisam sobrescrever','Compila, mas prioridade() lança exceção'],0,'Default traz o corpo pronto. É o jeito de evoluir uma interface sem quebrar quem já a implementa.',{titulo:'Default evolui',situacao:'Método novo com corpo na interface.',skill:'default',setup:{contrato:3},antes:{contrato:1},rotulo:'default',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`Build verde; ${P.c.ok||0} aviso(s) contado(s).`,erros:['Achar que default obriga a sobrescrever.']}),
 Q('<code>SmsNotificador</code> implementa Notificador e Auditavel; as duas têm <code>default String formatar(String)</code>. A classe não sobrescreve. O que o Java faz?',['Usa o da primeira interface do implements','Usa o da última','Erro de compilação: a classe precisa sobrescrever formatar'],2,'Não existe regra de ordem. Dois defaults sem parentesco são conflito; a classe sobrescreve e pode delegar com Auditavel.super.formatar(msg).',{titulo:'Dois defaults',situacao:'SMS com duas interfaces que trazem o mesmo default.',skill:'conflito',setup:{canal:1,sms:1},rotulo:'conflito',ate:P=>(P.c.erro||0)>=2,tempo:10,resultado:P=>`${P.c.erro||0} build(s) com erro: inherits unrelated defaults for formatar(String).`,erros:['Achar que a ordem no implements decide.','Achar que o problema só aparece ao chamar formatar.']}),
 Q('Sem CanalBase, o SMS implementa Notificador direto e o <code>enviar</code> dele não faz <code>enviados++</code>. O que se vê?',['Erro de compilação: falta o contador','Avisos saem, mas não são contados','Avisos não saem'],1,'Interface não exige campo nem contagem; o compilador não tem como cobrar. O código comum repetido em cada classe diverge em silêncio.',{titulo:'Sem classe base',situacao:'Cada canal implementa tudo sozinho.',skill:'abstrata',setup:{canal:1,base:false},rotulo:'sem CanalBase',ate:P=>(P.c.semConta||0)>=2,tempo:10,resultado:P=>`${P.c.semConta||0} aviso(s) entregue(s) sem contagem; nenhum erro de build.`,erros:['Achar que o compilador obriga a contar.','Achar que um default na interface poderia guardar o contador.']}),
 Q('Com <code>prioridade()</code> abstrato e implementado em Email e SMS, o main usa <code>new Alerta(msg -&gt; System.out.println("teste: " + msg))</code>. O que acontece?',['Compila: a lambda implementa enviar','Erro: Notificador não é interface funcional','Compila, e prioridade() devolve 0'],1,'Lambda precisa de exatamente um método abstrato. Com dois, o javac não sabe qual seria.',{titulo:'Lambda sem função única',situacao:'Interface com dois métodos abstratos e uma lambda.',skill:'lambda',setup:{canal:2,contrato:2},rotulo:'lambda',ate:P=>(P.c.erro||0)>=2,tempo:10,resultado:P=>`${P.c.erro||0} build(s) com erro: Notificador is not a functional interface.`,erros:['Achar que a lambda implementa “o primeiro” método.']}),
 Q('Mesma lambda, mas <code>prioridade()</code> virou <b>default</b>. E agora?',['Continua não compilando','Compila; o aviso sai, mas nada é contado','Compila e conta, como o Email'],1,'Default não conta como abstrato: a interface volta a ser funcional. Mas a lambda não herda CanalBase, então não há estado para contar.',{titulo:'Lambda volta a valer',situacao:'Interface funcional de novo; canal é uma lambda.',skill:'lambda',setup:{canal:2,contrato:3},antes:{canal:2,contrato:2},rotulo:'default + lambda',ate:P=>(P.c.semConta||0)>=2,tempo:10,resultado:P=>`Build verde; ${P.c.semConta||0} aviso(s) entregue(s) sem contagem.`,erros:['Achar que lambda herda o estado de uma classe base.']})],

skills:[
 {id:'contrato',nome:'Explicar a interface como contrato e prever o erro de quem não o cumpre',curto:'Contrato',
  main:Q('A interface ganhou <code>int prioridade();</code>. Onde aparece o erro?',['Na interface','Em cada classe concreta que a implementa e não tem prioridade()','Só quando alguém chamar prioridade()'],1,'A promessa é de quem diz implements. O javac acusa cada classe concreta que não cumpre.',{setup:{contrato:1},rotulo:'abstrato novo',ate:P=>(P.c.erro||0)>=1,tempo:8,resultado:P=>'Email e SMS em alerta: is not abstract and does not override abstract method prioridade().'}),
  nar:Q('Um método declarado em interface, sem corpo, é…',['private e opcional','public e abstrato: quem implementa precisa ter','static'],1,'Sem corpo e sem modificador, é public abstract.'),
  devil:Q('“Então marco <code>EmailNotificador</code> como <code>abstract</code> e o erro some.” Resolve?',['Resolve','O erro some na classe, mas agora não dá para fazer new EmailNotificador()','Não compila'],1,'Classe abstrata pode deixar métodos sem implementar, mas não pode ser instanciada. O main quebra.'),
  explica:'Interface lista métodos <b>abstratos</b> (implicitamente <code>public abstract</code>): é <b>o que</b> fazer. Uma classe concreta com <code>implements</code> precisa implementar <b>todos</b>, públicos; senão: <code>X is not abstract and does not override abstract method m()</code>. Uma classe pode implementar várias interfaces, mas estender só uma classe. Interface não tem <code>new</code>.',
  reteste:Q('<code>class Robo extends Maquina, Motor { }</code> (duas classes). O que acontece?',['Compila: herança múltipla','Erro de compilação: extends aceita uma classe só','Compila se Motor for abstrata'],1,'Várias, só com interfaces: class Robo extends Maquina implements Motor.'),
  tarefa:{texto:'O time decidiu: <b>cada canal precisa dizer a sua prioridade</b>, sem valor padrão (prioridade() continua abstrato). O build está quebrado. Faça <b>2 avisos seguidos</b> serem entregues.',setup:{contrato:1},restricao:c=>c.contrato===1||c.contrato===2,check:P=>P.s.seq.ent>=2,dica:'O erro diz quem não cumpriu a promessa. Sem valor padrão, quem precisa escrever o método?',ok:'Cada classe concreta implementou o método abstrato: o contrato está cumprido e o build voltou.'}},
 {id:'programar',nome:'Programar para a interface e trocar a implementação sem mexer no cliente',curto:'Para a interface',
  main:Q('Alerta guarda <code>EmailNotificador</code>. Para aceitar SMS, o que muda?',['Só o main','O tipo do campo e do construtor em Alerta (para Notificador)','Nada: SMS é Notificador, então funciona'],1,'O cliente está preso à classe concreta. Declarando pelo contrato, a troca passa a ser só no main.',{setup:{cliente:0,canal:1},rotulo:'preso',ate:P=>(P.c.erro||0)>=1,tempo:8,resultado:P=>'incompatible types: SmsNotificador cannot be converted to EmailNotificador.'}),
  nar:Q('<code>Notificador n = new SmsNotificador();</code> Isso compila?',['Sim: SmsNotificador é um Notificador','Não: os tipos são diferentes','Só com cast'],0,'Variável do tipo da interface aceita qualquer objeto de classe que a implemente.'),
  devil:Q('“Então toda classe deveria ter uma interface, por via das dúvidas.” Certo?',['Certo','Não: com uma única implementação e sem troca prevista, é só mais um arquivo','Certo, é regra do Java'],1,'Abstração tem custo. Extraia quando houver uma segunda implementação ou um dublê de teste.'),
  explica:'Declare variáveis, campos e parâmetros pelo <b>tipo mais geral que basta</b> (a interface) e use a classe concreta só no <code>new</code>: <code>List&lt;String&gt; l = new ArrayList&lt;&gt;()</code>, <code>Alerta(Notificador canal)</code>. Assim a troca de implementação acontece em um lugar só. O cuidado: a implementação nova precisa cumprir o que o cliente usa (<code>List.of</code> é List e não aceita <code>add</code>).',
  reteste:Q('<code>static int total(ArrayList&lt;String&gt; l)</code> recebe uma <code>LinkedList</code>. O que acontece?',['Funciona','Erro de compilação: incompatible types','Converte automaticamente'],1,'Troque o parâmetro para List<String>.'),
  tarefa:{texto:'Alerta está preso ao Email e o time quer mandar por SMS. Faça o Alerta entregar por <b>dois canais diferentes</b> trocando só o que o main entrega, <b>sem editar Alerta entre as trocas</b>.',setup:{cliente:0,canal:1},check:P=>P.s.canais.length>=2,dica:'Com qual tipo o Alerta aceitaria qualquer canal? Depois de acertar isso, troque o canal no main.',ok:'Alerta conhece só o contrato: Email, SMS ou lambda entram sem mudar uma linha dele.'}},
 {id:'default',nome:'Evoluir uma interface com default, static e private sem quebrar quem implementa',curto:'default',
  main:Q('A interface é usada por classes de outros times. Você precisa de <code>prioridade()</code>. Qual forma não quebra ninguém?',['int prioridade(); (abstrato)','default int prioridade() { return 1; }','static int prioridade() { return 1; }'],1,'Default dá um corpo herdado. Static não seria um método do objeto: não dá para sobrescrever nem chamar como canal.prioridade().',{setup:{contrato:3},antes:{contrato:1},rotulo:'default',ate:P=>(P.c.ok||0)>=1,tempo:8,resultado:P=>'Build verde: as classes herdaram prioridade().'}),
  nar:Q('Um método <code>default</code> em interface…',['Não tem corpo','Tem corpo, e quem implementa herda (ou sobrescreve)','Só pode ser chamado pela interface'],1,'É método de instância com implementação padrão (JDK 8).'),
  devil:Q('“Já que default tem corpo, coloco um contador <code>int enviados</code> na interface e incremento no default.” Funciona?',['Funciona','Não: campo de interface é static final (constante); não há estado por objeto','Funciona a partir do JDK 9'],1,'Interface não guarda estado de instância. Para isso, classe.'),
  explica:'<b>default</b> (JDK 8): método com corpo que as classes herdam; serve para evoluir a interface sem quebrar quem implementa. <b>static</b> (JDK 8): utilitário chamado pelo nome da interface (<code>Notificador.valido(msg)</code>), não herdado. <b>private</b> (JDK 9): ajudante para não repetir código entre defaults. Nenhum deles dá campo de instância à interface.',
  reteste:Q('Como chamar <code>static boolean valido(String)</code> declarado em Notificador?',['canal.valido(msg)','Notificador.valido(msg)','SmsNotificador.valido(msg)'],1,'Static de interface só pelo nome da interface.'),
  tarefa:{texto:'Notificador precisa de <code>prioridade()</code>, mas <b>Email e SMS são de outra equipe e você não pode editá-los</b>. O build quebrou. Faça <b>2 avisos contados seguidos</b>.',setup:{contrato:1},restricao:c=>c.contrato!==0&&c.contrato!==2,check:P=>P.s.seq.ok>=2,dica:'Se as classes não podem ganhar o método, de onde mais ele pode vir com um corpo pronto?',ok:'Com default, o método novo chega com corpo: as classes antigas compilam sem mudar uma linha.'}},
 {id:'conflito',nome:'Resolver conflito de defaults com Interface.super.metodo()',curto:'Conflito',
  main:Q('Classe implementa A e B, e as duas têm <code>default void ola()</code>. Sem sobrescrever, o que acontece?',['Usa o de A (primeira)','Erro de compilação: inherits unrelated defaults','Chama os dois'],1,'Não há regra de ordem entre interfaces sem parentesco.',{setup:{canal:1,sms:1},rotulo:'conflito',ate:P=>(P.c.erro||0)>=1,tempo:8,resultado:P=>'SMS e Auditavel em alerta.'}),
  nar:Q('Dentro da classe, como chamar o default <code>formatar</code> de Auditavel?',['super.formatar(msg)','Auditavel.super.formatar(msg)','Auditavel.formatar(msg)'],1,'Interface.super.metodo() escolhe de qual interface vem o default.'),
  devil:Q('“Resolvo trocando a ordem: <code>implements Auditavel, Notificador</code>.” Resolve?',['Resolve','Não: a ordem não importa; continua o mesmo erro','Resolve no JDK 21'],1,'Só sobrescrever o método resolve.'),
  explica:'Se uma classe herda o <b>mesmo default</b> de duas interfaces sem parentesco, não compila (<code>inherits unrelated defaults</code>). Solução: <b>sobrescrever</b> o método na classe. Dentro dele, <code>Auditavel.super.formatar(msg)</code> chama o default de Auditavel (ou combine os dois, ou escreva outro). <code>X.super</code> só vale para interface listada no <code>implements</code> da própria classe. E se uma classe da hierarquia declara o método, ela vence os defaults.',
  reteste:Q('A classe-mãe <code>Base</code> declara <code>public void ola()</code>, e a interface I tem <code>default void ola()</code>. <code>class C extends Base implements I</code> chama qual?',['O de I','O de Base: a classe vence','Erro de conflito'],1,'Método declarado em classe tem prioridade sobre default.'),
  tarefa:{texto:'Auditoria exige que o <b>SmsNotificador implemente Auditavel</b> (não tire). O build quebrou. Faça <b>2 avisos por SMS</b> serem entregues seguidos.',setup:{canal:1,sms:1},restricao:c=>c.canal===1&&c.sms!==0,check:P=>P.s.seq.ent>=2,dica:'O compilador não escolhe entre os dois formatar. Quem pode escolher?',ok:'A classe sobrescreveu formatar e escolheu um default com Auditavel.super: sem ambiguidade, o build volta.'}},
 {id:'abstrata',nome:'Escolher classe abstrata quando há estado e passos comuns',curto:'Abstrata',
  main:Q('Email e SMS precisam validar, formatar e <b>contar</b> cada envio; só a entrega muda. Onde colocar o contador?',['Num default da interface','Numa classe abstrata CanalBase, com entregar() abstrato','Copiar o código em cada classe'],1,'Estado por objeto pede classe; o passo que varia fica abstract.',{setup:{canal:1,base:false},rotulo:'sem base',ate:P=>(P.c.semConta||0)>=1,tempo:8,resultado:P=>'SMS entregou sem contar: a cópia do código divergiu.'}),
  nar:Q('Uma classe abstrata pode ter…',['Só métodos abstratos','Campos, construtor, métodos prontos e métodos abstratos','Só constantes'],1,'Ela é uma classe normal que não pode ser instanciada.'),
  devil:Q('“Então troco Notificador por uma classe abstrata e pronto, sem interface.” Algum custo?',['Nenhum','Sim: quem já estende outra classe não pode mais ser um canal, e lambda deixa de servir','Só de desempenho'],1,'Herança de classe é única e acopla. Interface + classe base mantém as duas portas.'),
  explica:'Classe <b>abstrata</b> = classe incompleta: tem <b>estado</b> (campos), <b>construtor</b> (chamado com <code>super(…)</code>), métodos prontos e métodos <code>abstract</code> que as filhas implementam. Não tem <code>new</code>. Use quando as implementações compartilham estado ou um algoritmo; deixe <code>final</code> o passo que ninguém deve pular. Custo: gasta a única herança e acopla a filha à mãe.',
  reteste:Q('<code>new CanalBase("x")</code>, sendo CanalBase abstrata. O que acontece?',['Cria um canal sem entrega','Erro de compilação: is abstract; cannot be instantiated','NullPointerException ao enviar'],1,'Só as subclasses concretas têm new.'),
  tarefa:{texto:'O canal é <b>SMS</b> (não mude) e os avisos saem sem contagem. Faça <b>3 avisos seguidos entregues e contados</b>.',setup:{canal:1,base:false},restricao:c=>c.canal===1,check:P=>P.s.seq.ok>=3,dica:'O Email conta e o SMS não: o código foi copiado. Onde esse código poderia morar uma vez só, com o contador?',ok:'CanalBase guarda o estado e faz validar, formatar e contar em um lugar só; o SMS só implementa entregar.'}},
 {id:'lambda',nome:'Reconhecer uma interface funcional e implementá-la com lambda',curto:'Lambda',
  main:Q('<code>Notificador</code> tem <code>enviar</code> abstrato, <code>formatar</code> default e <code>valido</code> static. Aceita lambda?',['Não: tem três métodos','Sim: só um método abstrato','Só com @FunctionalInterface'],1,'Defaults e static não contam. Um abstrato só = funcional; a anotação é opcional.',{setup:{canal:2},rotulo:'lambda',ate:P=>(P.c.semConta||0)>=1,tempo:8,resultado:P=>'A lambda entregou: teste: estoque baixo.'}),
  nar:Q('Uma lambda <code>msg -&gt; …</code> implementa…',['Qualquer classe','O único método abstrato de uma interface funcional','Todos os métodos da interface'],1,'A interface funcional é o “alvo” da lambda.'),
  devil:Q('“Lambda é sempre melhor que escrever a classe.” Certo?',['Certo','Não: sem estado, sem outros métodos e com nome genérico no stack trace','Certo, é mais rápida'],1,'Bom para comportamento curto. Para estado e vários métodos, classe.'),
  explica:'<b>Interface funcional</b> = exatamente <b>um</b> método abstrato (defaults e static não contam). Ela pode ser implementada por uma <b>lambda</b>: <code>Notificador n = msg -&gt; System.out.println(msg);</code>. <code>@FunctionalInterface</code> é opcional e faz o compilador recusar um segundo abstrato. Comparator, Runnable e Predicate são exemplos da JDK. Lambda não tem estado próprio nem herda classe.',
  reteste:Q('<code>Runnable r = () -&gt; System.out.println("oi");</code> O que é <code>Runnable</code> aqui?',['Uma classe abstrata','Uma interface funcional (run())','Uma palavra-chave'],1,'Runnable tem um único método abstrato: run().'),
  tarefa:{texto:'O main usa uma <b>lambda</b> como canal de teste e <code>prioridade()</code> precisa existir no contrato (não remova; mantenha a lambda). O build quebrou. Faça <b>2 avisos seguidos</b> serem entregues.',setup:{canal:2,contrato:2},restricao:c=>c.canal===2&&c.contrato!==0,check:P=>P.s.seq.ent>=2,dica:'A lambda precisa de exatamente um método sem corpo. Como prioridade() pode existir sem contar como abstrato?',ok:'Com prioridade() como default, Notificador volta a ter um só abstrato: a lambda implementa enviar.'}}],

diagnostico:[
 Q('Uma classe pode…',['Estender várias classes','Implementar várias interfaces e estender uma classe','Implementar uma interface só','Não sei'],1,'',{skill:'contrato'}),
 Q('Por que declarar <code>List&lt;String&gt; l = new ArrayList&lt;&gt;()</code> em vez de <code>ArrayList&lt;String&gt; l</code>?',['Fica mais rápido','Quem usa l não depende da classe concreta; trocar fica fácil','É obrigatório','Não sei'],1,'',{skill:'programar'}),
 Q('Um método <code>default</code> em interface…',['Não tem corpo','Tem corpo e é herdado por quem implementa','É static','Não sei'],1,'',{skill:'default'}),
 Q('Onde guardar um contador de envios compartilhado por todas as implementações?',['Numa interface','Numa classe (abstrata) base','Numa lambda','Não sei'],1,'',{skill:'abstrata'}),
 Q('Uma interface com exatamente um método abstrato pode ser implementada por…',['Uma lambda','Só por enum','Nada além de classe','Não sei'],0,'',{skill:'lambda'})],

final:{pergunta:Q('Palco: Alerta preso ao Email, main entregando SMS, <code>prioridade()</code> abstrato sem implementação, SMS com Auditavel sem resolver e sem CanalBase. Quantos problemas independentes?',['Um: o build','Quatro: cliente preso, contrato não cumprido, conflito de defaults e contagem que falta','Dois: build e contagem'],1,'Três quebram o build por motivos diferentes; o quarto (contagem) só aparece depois que compila.',{setup:{cliente:0,canal:1,contrato:1,sms:1,base:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Requisitos fixos: canal <b>SMS</b>, <code>prioridade()</code> no contrato e SMS <b>implementando Auditavel</b> (não mude esses três). Faça <b>4 avisos seguidos entregues e contados</b>.',setup:{cliente:0,canal:1,contrato:1,sms:1,base:false},restricao:c=>c.canal===1&&c.contrato!==0&&c.sms!==0,
  check:P=>P.s.seq.ok>=4,dica:'Siga o erro de compilação até o build ficar verde, um por vez. Depois que compilar, olhe o contador: o aviso é contado?',ok:'Alerta pela interface, prioridade() cumprida (implementada ou default), conflito resolvido com Auditavel.super e estado comum em CanalBase: compila, entrega e conta.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · O teste que precisava mandar e-mail de verdade',partes:[['Cenário.','<code>Relatorio</code> recebia um <code>EmailNotificador</code> no construtor. Todo teste unitário tentava falar com o servidor de e-mail.'],['Causa.','Cliente preso à classe concreta: não havia como entregar outra coisa.'],['Correção.','<code>Relatorio(Notificador canal)</code>; no teste, <code>msg -&gt; enviadas.add(msg)</code> guarda as mensagens numa lista para conferir.','mid']]},
  {q:'Caso 2 · A biblioteca que quebrou três times',partes:[['Cenário.','Uma interface interna ganhou um método abstrato numa versão nova. Três projetos que a implementavam pararam de compilar ao atualizar.'],['Causa.','Método abstrato novo é obrigação nova para toda implementação.'],['Correção.','Publicar o método como <code>default</code> com comportamento seguro, e anunciar se um dia ele virar obrigatório.','mid']]},
  {q:'Caso 3 · Três relatórios, três contagens diferentes',partes:[['Cenário.','Três classes copiavam o mesmo código de abrir, escrever cabeçalho, contar linhas e fechar. Uma correção entrou em duas e esqueceu a terceira.'],['Causa.','Código comum repetido diverge.'],['Correção.','Classe abstrata com o algoritmo em um método <code>final</code> e só o “escrever corpo” como <code>abstract</code> (Template Method).','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Implementar sem public','<p><code>void enviar(String msg)</code> numa classe que implementa a interface não compila: <code>attempting to assign weaker access privileges; was public</code>.</p>'],
  ['Achar que a ordem do implements resolve conflito','<p>Não resolve: sobrescreva o método e escolha com <code>X.super.m()</code>.</p>'],
  ['Pôr estado na interface','<p><code>int enviados = 0;</code> dentro de interface é <code>public static final</code>: uma constante, igual para todos, que não pode mudar.</p>'],
  ['Herdar só para reaproveitar um método','<p>Se a filha não “é um” tipo da mãe, prefira composição (guardar um objeto e chamar) ou um método static utilitário.</p>'],
  ['Interface para tudo','<p>Uma interface por classe, sem segunda implementação, só duplica nomes. Extraia quando houver necessidade.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Contrato','interface · método abstrato (public) · implements · várias interfaces · extends único · sem new'],['Evolução','default · static · private (JDK 9) · abstrato novo quebra · conflito de defaults · X.super.m() · classe vence'],['Classe abstrata','abstract · estado · construtor e super(…) · método abstract · final no passo comum · sem new'],['Uso','programar para a interface · List × ArrayList · trocar implementação no new · contrato × garantias (List.of)'],['Funcional','um método abstrato · lambda · @FunctionalInterface · Comparator, Runnable · sealed (JDK 17) limita quem implementa']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Java moderno (records, sealed e pattern matching)','SOLID','Design patterns']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-9.html">JLS 21, capítulo 9 · Interfaces (métodos abstratos, default, static, private; interfaces funcionais em §9.8)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.1.1.1">JLS 21, §8.1.1.1 · abstract Classes</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.4.8">JLS 21, §8.4.8 · Inheritance, Overriding, and Hiding (defaults herdados e conflito)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.12.1">JLS 21, §15.12.1 · TypeName.super.m()</a>','<a href="https://openjdk.org/jeps/213">JEP 213 · Milling Project Coin (métodos private em interface, JDK 9)</a>','<a href="https://openjdk.org/jeps/409">JEP 409 · Sealed Classes (JDK 17)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html">API do JDK 21 · java.util.List (operações opcionais, List.of imutável)</a>','<a href="https://dev.java/learn/interfaces/">dev.java · Interfaces</a>']}]
};
})();
