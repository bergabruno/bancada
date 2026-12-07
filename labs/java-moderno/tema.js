/* Tema: Java moderno — records, sealed, pattern matching, switch e data-oriented programming (Java 21–25+). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});
const buildQuebrado=c=>c.novoTipo&&c.exaustivo&&!c.casePort;
/* ---------- simulação ----------
 Eventos de contrato chegam como JSON, viram records e passam por um switch sobre uma sealed interface:
 sealed interface Operacao permits NovoContrato, Refinanciamento (+ Portabilidade quando ligado). */
function evento(P){const c=P.cfg,s=P.s;if(buildQuebrado(c))return;
 const r=P.rand();let k='ok',dst;P.count('ev');
 const nulo=P.rand()<c.nulos/100,inval=!nulo&&P.rand()<c.inv/100;
 P.send('src','deser','ok',()=>{
  if(inval&&c.compacto){P.count('barr');P.win('ev','mid');P.flash('deser','mid');P.log('IllegalArgumentException',{onde:'construtor compacto'});return}
  P.send('deser','sw',nulo?'mid':'ok',()=>{
   if(nulo){if(c.caseNull){P.count('nullOk');P.win('ev','mid');P.send('sw','npe','blocked')}else{P.count('npe');P.win('ev','fail');P.send('sw','npe','fail');P.log('NullPointerException',{})}return}
   const port=c.novoTipo&&r<.3;
   if(port&&!c.casePort){P.count('silencio');P.win('ev','fail');P.send('sw','def','fail');P.log('caiu-no-default',{tipo:'Portabilidade'});return}
   dst=port?'hPort':r<.65?'hNovo':'hRefin';
   const alter=c.mutavel&&P.rand()<.25;
   if(inval){k='fail';P.count('corromp');P.log('valor-invalido-processado',{})}
   else if(alter){k='fail';P.count('alterado');P.log('objeto-alterado-por-outro-handler',{})}
   else P.count('ok');
   P.win('ev',k);P.send('sw',dst,k)})})}

const palco={
 nodes:[
  {id:'src',label:'Fila',x:.1,y:.16},{id:'build',label:'javac',x:.36,y:.16},{id:'hNovo',label:'Contratar',x:.62,y:.16},{id:'hRefin',label:'Refin.',x:.88,y:.16},
  {id:'deser',label:'Record',x:.1,y:.5},{id:'sw',label:'switch',x:.36,y:.5},{id:'hPort',label:'Portar',x:.62,y:.5},
  {id:'npe',label:'null',x:.36,y:.84},{id:'def',label:'default',x:.62,y:.84}],
 edges:[{from:'src',to:'deser'},{from:'deser',to:'sw'},{from:'build',to:'sw',dash:true},{from:'sw',to:'hNovo'},{from:'sw',to:'hRefin'},
  {from:'sw',to:'hPort',show:c=>c.novoTipo},{from:'sw',to:'def',dash:true,show:c=>!c.exaustivo},{from:'sw',to:'npe',dash:true}],
 defaults:{rps:4,novoTipo:false,exaustivo:true,casePort:false,nulos:0,caseNull:false,inv:0,compacto:true,mutavel:false},
 controls:[
  {type:'range',key:'rps',label:'Eventos por segundo',min:0,max:10},
  {type:'range',key:'nulos',label:'Payload nulo',min:0,max:50,step:5,fmt:v=>v+'%'},
  {type:'range',key:'inv',label:'Valor inválido (≤ 0)',min:0,max:50,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'novoTipo',label:'Nova variante Portabilidade'},
  {type:'toggle',key:'exaustivo',label:'switch',onTxt:'exaustivo (sem default)',offTxt:'com default'},
  {type:'toggle',key:'casePort',label:'case Portabilidade'},
  {type:'toggle',key:'caseNull',label:'case null'},
  {type:'toggle',key:'compacto',label:'Validação no construtor compacto'},
  {type:'toggle',key:'mutavel',label:'Modelo',onTxt:'classe mutável com setters',offTxt:'record imutável'}],
 presets:[
  {label:'Modelo saudável',cfg:{}},
  {label:'Nova variante + default',cfg:{novoTipo:true,exaustivo:false}},
  {label:'Nova variante + exaustivo',cfg:{novoTipo:true}},
  {label:'Payload nulo',cfg:{nulos:30}},
  {label:'Sem validação',cfg:{inv:30,compacto:false}},
  {label:'Classe mutável',cfg:{mutavel:true}}],
 counters:[
  {key:'ok',label:'Processados'},
  {key:'silencio',label:'Caíram no default',tone:'fail'},
  {key:'npe',label:'NPE',tone:'fail'},
  {key:'corC',label:'Dado errado',get:P=>String((P.c.corromp||0)+(P.c.alterado||0)),dep:['corromp','alterado'],tone:'fail'},
  {key:'barr',label:'Barrados na criação',tone:'mid'},
  {key:'bC',label:'Build',get:P=>buildQuebrado(P.cfg)?'quebrou (bom!)':'verde',dep:['ev']}],
 windows:[{key:'ev',label:'Últimos eventos',size:12}],
 legend:[['ok','tratado corretamente'],['mid','barrado ou tratado como nulo'],['fail','erro ou tratamento errado'],['mute','case null']],
 configNome:'Operacao.java (simulação)',
 init(P){return {}},
 tick(P){const c=P.cfg;if(c.rps>0)P.every('e',1/c.rps,()=>evento(P))},
 paint(P){const c=P.cfg,bq=buildQuebrado(c);
  P.node('build',{st:bq?'alert':'on',sub:bq?'switch incompleto':'compilou'});
  P.node('src',{st:bq?'off':'on',sub:c.rps+'/s'});
  P.node('deser',{st:c.compacto?'on':'mid',sub:c.mutavel?'classe mutável':c.compacto?'valida no ctor':'sem validação'});
  P.node('sw',{st:bq?'off':'on',sub:c.exaustivo?'exaustivo':'com default'});
  P.node('hNovo',{st:'on',sub:'NovoContrato'});P.node('hRefin',{st:'on',sub:'Refinanc.'});
  P.node('hPort',{st:c.novoTipo?(c.casePort?'on':'off'):'off',sub:c.novoTipo?(c.casePort?'Portabilidade':'sem case'):'não existe'});
  P.node('def',{st:c.exaustivo?'off':(P.c.silencio?'alert':'idle'),sub:c.exaustivo?'—':'log.warn(...)'});
  P.node('npe',{st:(P.c.npe||0)?'alert':c.caseNull?'on':'idle',sub:c.caseNull?'case null':'sem case null'})},
 configText(c){return [
  'sealed interface Operacao permits NovoContrato, Refinanciamento'+(c.novoTipo?', Portabilidade':'')+' {}',
  (c.mutavel?'final class NovoContrato implements Operacao { BigDecimal valor; void setValor(..) }':'record NovoContrato(String cpf, BigDecimal valor) implements Operacao {'),
  (c.mutavel?'  // sem validação central':c.compacto?'  NovoContrato { if (valor.signum() <= 0) throw new IllegalArgumentException(); }':'  // sem construtor compacto'),
  '}',
  'String tratar(Operacao op) {',
  '  return switch (op) {',
  (c.caseNull?'    case null -> "ignorado";':'    // sem case null: null lança NullPointerException'),
  '    case NovoContrato n -> contratar(n);',
  '    case Refinanciamento r -> refinanciar(r);',
  (c.casePort?'    case Portabilidade p -> portar(p);':'    // sem case Portabilidade'),
  (c.exaustivo?'    // sem default: o compilador confere a cobertura':'    default -> { log.warn("ignorado"); yield "?"; }'),
  '  };',
  '}',
  '# carga: '+c.rps+' eventos/s, '+c.nulos+'% nulos, '+c.inv+'% inválidos'].join('\n')},
 leitura(P){const c=P.cfg,t=[];
  if(buildQuebrado(c))return '<b>O build quebrou</b>: o switch exaustivo sobre a sealed interface não cobre Portabilidade. Isso é bom: o erro apareceu no javac, não em produção.';
  t.push(c.exaustivo?'Switch <b>exaustivo</b>: o compilador garante que toda variante tem um case.':'Switch com <b>default</b>: variante nova compila e cai no default em silêncio.');
  if(P.c.silencio)t.push(`<b>${P.c.silencio}</b> portabilidade(s) foram para o default.`);
  if(P.c.npe)t.push(`<b>${P.c.npe}</b> NPE: switch de padrões sem case null lança NullPointerException.`);
  if(P.c.corromp)t.push(`<b>${P.c.corromp}</b> evento(s) com valor inválido processados: falta validar na criação.`);
  if(P.c.alterado)t.push(`<b>${P.c.alterado}</b> evento(s) alterados por outro handler: objeto mutável compartilhado.`);
  if(P.c.barr)t.push(`<b>${P.c.barr}</b> barrado(s) no construtor compacto, antes de entrar no sistema.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['record (Java 16)','Classe final e imutável para dados: componentes, construtor canônico, acessores, equals/hashCode/toString.','Campos são final (rasa: uma List dentro pode mudar; copie com List.copyOf). Construtor compacto valida e normaliza. Pode implementar interfaces e ter métodos.','Um formulário preenchido e lacrado.','<code>record Parcela(int numero, BigDecimal valor) {}</code>'],
 ['Construtor compacto','Bloco sem parâmetros que roda antes da atribuição dos campos.','Lugar para invariantes: objeto inválido não existe. Desde o Java 25 (JEP 513, flexible constructor bodies), instruções podem vir antes de super()/this() em construtores comuns.','Porteiro que confere o documento antes de entrar.','<code>Parcela { if (valor.signum() &lt;= 0) throw new IllegalArgumentException(); }</code>'],
 ['sealed (Java 17)','Classe/interface que declara exatamente quem pode estendê-la (permits).','Subtipos: final, sealed ou non-sealed. O compilador conhece o conjunto fechado e pode verificar exaustividade.','Um cardápio fechado: só esses pratos existem.','<code>sealed interface Operacao permits NovoContrato, Refinanciamento {}</code>'],
 ['Pattern matching para instanceof (16)','Testa e extrai numa expressão.','<code>if (op instanceof NovoContrato n)</code> elimina o cast.','Conferir e já pegar.','<code>if (o instanceof String s &amp;&amp; !s.isBlank())</code>'],
 ['switch com padrões (21)','switch sobre tipos, com record patterns, guardas (when) e case null.','Como expressão, precisa ser exaustivo: sobre sealed, sem default, o compilador avisa quando surge variante nova. Sem case null, null lança NPE.','Uma triagem que exige um destino para cada tipo de paciente.','<code>case Refinanciamento(var cpf, var v) when v.compareTo(LIMITE) &gt; 0 -&gt; ...</code>'],
 ['Record patterns (21) e _ (22)','Desestruturar records no case, inclusive aninhados; _ ignora o que não interessa (JEP 456).','Torna o código de dados declarativo.','Abrir a caixa e pegar só o que precisa.','<code>case NovoContrato(_, var valor) -&gt; ...</code>'],
 ['Padrões primitivos (preview)','instanceof e switch com tipos primitivos e conversões seguras.','5ª preview no JDK 27 (JEP 532). Use só com --enable-preview.','—','<code>switch (codigo) { case int i when i &gt; 0 -&gt; ... }</code>'],
 ['Data-oriented programming','Modelar dados como dados: imutáveis, transparentes, com variantes fechadas; comportamento em funções que fazem pattern matching.','Complementa OO: bom para mensagens, eventos, DTOs, resultados (sucesso/erro). Regras: dados imutáveis; variantes sealed; tornar estados ilegais irrepresentáveis; validar na fronteira.','Um formulário padronizado em vez de cartas livres.','<code>sealed interface Resultado permits Aprovado, Recusado</code> no lugar de flags booleanas.']];

window.TEMA={
id:'java-moderno',titulo:'Java moderno: records, sealed e pattern matching',curto:'Java moderno',alvo:4,
premissa:'Nível assumido: intermediário (Java 11/17 no dia a dia). Estado em dez/2026: Java 25 LTS e 27 atual. Tipos de contrato do exemplo são hipotéticos; o palco simula o fluxo de eventos.',
palco,
inicio:{titulo:'Deixe o compilador conferir os seus casos',
 lead:'Records, sealed e switch com padrões transformam regras como “toda operação é contratação, refinanciamento ou portabilidade” em algo que o compilador verifica. Quando uma variante nova aparece, quem quebra é o build, não a produção.',
 pontos:[['Por que existe','Java era verboso para modelar dados (POJOs, equals, builders) e frágil para variantes (instanceof em cascata, default que engole casos).'],
  ['O que muda','Dados imutáveis e válidos desde a criação; hierarquias fechadas; switch exaustivo com desestruturação.'],
  ['Onde quebra','default que esconde variantes novas, null sem case null, record sem validação, records com coleções mutáveis.'],
  ['Linha do tempo','16 records · 17 sealed · 21 switch com padrões e record patterns · 22 _ · 25 construtores flexíveis, imports de módulo e main simplificado · 27 padrões primitivos em 5ª preview.']]},
labIntro:'Mexa nos controles. O código ao lado muda junto: linhas vermelhas diferem do padrão.',

context:[
 {titulo:'Modelo saudável',cfg:{},texto:'Eventos chegam, viram records válidos e um switch exaustivo manda cada variante para o seu handler.',olhe:'tokens azuis para Contratar e Refinanciar.',foco:['sw']},
 {titulo:'Chega Portabilidade, com default',cfg:{novoTipo:true,exaustivo:false},texto:'Outro time adicionou a variante. Como o switch tem default, tudo compila. Em produção, as portabilidades caem no default com um log.warn que ninguém lê.',olhe:'tokens vermelhos para default.',foco:['def']},
 {titulo:'Mesma mudança, switch exaustivo',cfg:{novoTipo:true},texto:'Sem default, o javac sabe que falta um caso e o build quebra. O erro aparece no PR.',olhe:'javac vermelho; nada roda com o código incompleto.',foco:['build','sw']},
 {titulo:'Adiciona o case',cfg:{novoTipo:true,casePort:true},texto:'Com case Portabilidade, o build volta e cada variante tem destino.',olhe:'tokens para Portar.',foco:['hPort']},
 {titulo:'Payload nulo',cfg:{nulos:30},texto:'Switch de padrões sem case null lança NullPointerException. É proposital: null não é um tipo.',olhe:'NPE vermelho.',foco:['npe']},
 {titulo:'Valor inválido',cfg:{inv:30,compacto:false},texto:'Sem validação no construtor, um contrato com valor ≤ 0 entra e é processado. Com o construtor compacto, ele nem chega a existir.',olhe:'dado errado subindo.',foco:['deser']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um conjunto de recursos (Java 16–25) para <b>programação orientada a dados</b>: modelar informação com tipos fechados e imutáveis, e processá-la com pattern matching.</p>'],
  ['Relação com hexagonal','<p>Comandos e eventos das portas viram records; resultados viram sealed (Aprovado | Recusado). O domínio continua com objetos ricos onde há comportamento.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto.</li><li>Conceitos.</li><li>Passos: refatorar um modelo.</li><li>Cenários e lab.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Linha do tempo (estado em dez/2026)',head:['Versão','Recurso'],rows:[['16','records; instanceof com padrão'],['17 LTS','sealed classes'],['21 LTS','switch com padrões (JEP 441); record patterns (JEP 440)'],['22','variáveis e padrões sem nome _ (JEP 456)'],['25 LTS','flexible constructor bodies (JEP 513); module imports (JEP 511); compact source files e main de instância (JEP 512)'],['27','padrões primitivos em 5ª preview (JEP 532)']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[['record × entidade JPA','Entidade precisa de identidade mutável e proxy; record serve para DTO, projeção, evento.'],['record × Lombok @Value','Record é linguagem, com padrões e serialização segura; Lombok é geração de código.'],['sealed × final','final: nenhum subtipo. sealed: só os listados.'],['default × exaustividade','default desliga a verificação do compilador.'],['imutável × raso','Componente List continua mutável; use List.copyOf.']]}],

passosCfg:{rps:2},
passos:[
 {titulo:'De POJO a record',passos:[
  {t:'Antes',d:'Classe com getters, setters, equals e hashCode.',code:'public class NovoContrato {\n  private String cpf; private BigDecimal valor;\n  // getters, setters, equals, hashCode, toString...\n}',foco:['deser'],cfg:{mutavel:true}},
  {t:'Record',d:'Imutável, com equals/hashCode por valor.',code:'+ record NovoContrato(String cpf, BigDecimal valor) implements Operacao {}',cfg:{mutavel:false},foco:['deser']},
  {t:'Construtor compacto',d:'Invariantes na criação.',code:'record NovoContrato(String cpf, BigDecimal valor) implements Operacao {\n+ NovoContrato {\n+   Objects.requireNonNull(cpf);\n+   if (valor.signum() <= 0) throw new IllegalArgumentException("valor");\n+ }\n}',cfg:{compacto:true},foco:['deser']},
  {t:'Coleções',d:'Cópia defensiva.',code:'record Contrato(List<Parcela> parcelas) {\n+ Contrato { parcelas = List.copyOf(parcelas); }\n}'}]},
 {titulo:'Hierarquia fechada e switch',passos:[
  {t:'sealed',d:'O conjunto de variantes é declarado.',code:'sealed interface Operacao permits NovoContrato, Refinanciamento {}',foco:['sw']},
  {t:'switch exaustivo',d:'Sem default; o compilador confere.',code:'return switch (op) {\n  case NovoContrato n -> contratar(n);\n  case Refinanciamento r -> refinanciar(r);\n};',foco:['sw','hNovo','hRefin'],caminho:['deser','sw','hNovo']},
  {t:'Nova variante',d:'Adicionou Portabilidade ao permits: todo switch exaustivo quebra no build.',code:'~ sealed interface Operacao permits NovoContrato, Refinanciamento, Portabilidade {}\n→ error: the switch expression does not cover all possible input values',cfg:{novoTipo:true},foco:['build'],tipo:'fail'},
  {t:'Record patterns e guardas',d:'Desestrutura e filtra.',code:'case Portabilidade(var cpf, var origem, var saldo)\n     when saldo.compareTo(LIMITE) > 0 -> analisarManual(cpf);\ncase Portabilidade p -> portar(p);',cfg:{casePort:true},foco:['hPort'],caminho:['sw','hPort']},
  {t:'case null',d:'Trate explicitamente ou aceite a NPE.',code:'case null -> throw new IllegalArgumentException("operação ausente");'}]},
 {titulo:'Data-oriented programming',passos:[
  {t:'Resultado como tipo',d:'Em vez de boolean + mensagem, variantes.',code:'sealed interface Resultado permits Aprovado, Recusado {}\nrecord Aprovado(String contrato) implements Resultado {}\nrecord Recusado(String motivo) implements Resultado {}'},
  {t:'Estados ilegais irrepresentáveis',d:'Recusado sem motivo não compila; Aprovado sem contrato não existe.'},
  {t:'Comportamento fora dos dados',d:'Funções com switch, ou métodos no record quando a regra é do próprio dado. Escolha pela pergunta: quem muda mais, as variantes ou as operações?'}]}],

cenarios:[
 Q('Nova variante Portabilidade e o switch tem default. O que acontece?',['Não compila','Compila e as portabilidades caem no default em silêncio','NPE'],1,'default desliga a verificação.',{titulo:'Nova variante + default',situacao:'switch com default.',skill:'sealed',setup:{novoTipo:true,exaustivo:false},rotulo:'default',ate:P=>(P.c.silencio||0)>=3,tempo:10,resultado:P=>`${P.c.silencio||0} no default.`,erros:['Achar que default é “programação defensiva” num tipo sealed.']}),
 Q('Mesma variante com switch exaustivo sem o case. O que acontece?',['Roda e ignora','O build quebra'],1,'O compilador conhece o conjunto.',{titulo:'Nova variante + exaustivo',situacao:'Sem default.',skill:'sealed',setup:{novoTipo:true},rotulo:'exaustivo',tempo:4,resultado:P=>'Build: '+(buildQuebrado(P.cfg)?'quebrou.':'verde.'),erros:['Adicionar default para “calar” o compilador.']}),
 Q('30% de payload nulo, switch sem case null. Resultado?',['Cai no default','NullPointerException','Ignorado'],1,'Comportamento definido da linguagem.',{titulo:'Nulos',situacao:'Sem case null.',skill:'switch',setup:{nulos:30},rotulo:'nulos',ate:P=>(P.c.npe||0)>=3,tempo:10,resultado:P=>`${P.c.npe||0} NPE.`,erros:['Achar que default pega null.']}),
 Q('Sem validação no record, 30% com valor ≤ 0. O que passa?',['Nada','Os inválidos são processados'],1,'Validação na criação evita.',{titulo:'Sem construtor compacto',situacao:'Record sem invariantes.',skill:'records',setup:{inv:30,compacto:false},rotulo:'sem validação',ate:P=>(P.c.corromp||0)>=3,tempo:10,resultado:P=>`${P.c.corromp||0} processados com valor inválido.`,erros:['Validar em cada handler (e esquecer em um).']}),
 Q('Contrato como classe mutável compartilhada entre handlers. Risco?',['Nenhum','Um handler altera o objeto que outro está usando'],1,'Imutabilidade elimina a classe de bug.',{titulo:'Classe mutável',situacao:'Setters compartilhados.',skill:'dop',setup:{mutavel:true},rotulo:'mutável',ate:P=>(P.c.alterado||0)>=2,tempo:12,resultado:P=>`${P.c.alterado||0} alterados.`,erros:['Copiar o objeto “quando lembrar”.']})],

skills:[
 {id:'records',nome:'Records e invariantes',curto:'Records',
  main:Q('Record sem construtor compacto e 30% de valores inválidos. O que acontece?',['Barrados','Processados'],1,'Record não valida sozinho.',{setup:{inv:30,compacto:false},rotulo:'sem validação',ate:P=>(P.c.corromp||0)>=2,tempo:8,resultado:P=>`${P.c.corromp||0} inválidos processados.`}),
  nar:Q('Onde validar invariantes de um record?',['No handler','No construtor compacto'],1,'Objeto inválido não nasce.'),
  devil:Q('Record com List é totalmente imutável, certo?',['Certo','Não: a lista pode mudar; use List.copyOf'],1,'Imutabilidade rasa.'),
  explica:'Record = dados imutáveis com construtor canônico. O <b>construtor compacto</b> valida e normaliza antes de atribuir. Imutabilidade é rasa: copie coleções.',
  reteste:Q('Record pode ser entidade JPA?',['Sim, ideal','Não é adequado: JPA precisa de construtor vazio e mutabilidade'],1,'Use para DTO/projeção.'),
  tarefa:{texto:'Com <b>30% de valores inválidos</b>, processe <b>15 eventos</b> sem nenhum dado errado.',setup:{inv:30,compacto:false},restricao:c=>c.inv>=30,check:P=>(P.c.ok||0)>=15&&!(P.c.corromp),dica:'O inválido não deve nem existir. Reinicie o palco.',ok:'Invariantes na criação.'}},
 {id:'sealed',nome:'sealed e exaustividade',curto:'Sealed',
  main:Q('Variante nova com switch com default. O compilador avisa?',['Sim','Não'],1,'default cobre tudo, inclusive o que não devia.',{setup:{novoTipo:true,exaustivo:false},rotulo:'default',ate:P=>(P.c.silencio||0)>=2,tempo:8,resultado:P=>`${P.c.silencio||0} no default.`}),
  nar:Q('O que sealed informa ao compilador?',['Que a classe é final','O conjunto fechado de subtipos'],1,'permits.'),
  devil:Q('default é mais seguro: se vier algo novo, pelo menos não quebra. Certo?',['Certo','Não: troca erro de compilação por bug silencioso em produção'],1,'Prefira quebrar o build.'),
  explica:'Com <b>sealed</b>, o compilador conhece todas as variantes. Switch como expressão sem default precisa cobri-las: variante nova quebra o build em todos os pontos que precisam decidir.',
  reteste:Q('Subtipo de sealed precisa ser…',['Só final','final, sealed ou non-sealed'],1,'Três opções.'),
  tarefa:{texto:'Com a variante <b>Portabilidade</b>, processe <b>15 eventos</b> sem nenhum cair no default.',setup:{novoTipo:true,exaustivo:false},restricao:c=>c.novoTipo,check:P=>(P.c.ok||0)>=15&&!(P.c.silencio),dica:'Cada variante precisa de destino. Reinicie o palco.',ok:'Toda variante tratada.'}},
 {id:'switch',nome:'switch com padrões e null',curto:'switch',
  main:Q('Switch de padrões recebe null sem case null. Resultado?',['default','NPE'],1,'Regra da linguagem.',{setup:{nulos:30},rotulo:'nulos',ate:P=>(P.c.npe||0)>=2,tempo:8,resultado:P=>`${P.c.npe||0} NPE.`}),
  nar:Q('Qual palavra adiciona condição a um case?',['if','when'],1,'Guarda.'),
  devil:Q('default pega null, então não preciso de case null. Certo?',['Certo','Não: default não casa null'],1,'Só case null.'),
  explica:'switch com padrões: tipos, record patterns, guardas <code>when</code>, <code>_</code> para ignorar. <code>null</code> só casa com <code>case null</code> (pode ser <code>case null, default</code>).',
  reteste:Q('case NovoContrato(_, var v) faz o quê?',['Erro','Ignora o cpf e extrai o valor'],1,'Padrão sem nome.'),
  tarefa:{texto:'Com <b>30% de nulos</b>, processe <b>15 eventos</b> com <b>zero NPE</b>.',setup:{nulos:30},restricao:c=>c.nulos>=30,check:P=>(P.c.ok||0)>=15&&!(P.c.npe),dica:'Uma linha no switch.',ok:'null tratado explicitamente.'}},
 {id:'dop',nome:'Data-oriented programming',curto:'DOP',
  main:Q('Objeto mutável compartilhado entre handlers. Efeito?',['Nenhum','Alterações cruzadas'],1,'Estado compartilhado mutável.',{setup:{mutavel:true},rotulo:'mutável',ate:P=>(P.c.alterado||0)>=2,tempo:10,resultado:P=>`${P.c.alterado||0} alterados.`}),
  nar:Q('Primeira regra da DOP?',['Herança profunda','Dados imutáveis'],1,'Imutável e transparente.'),
  devil:Q('DOP substitui orientação a objetos, certo?',['Certo','Não: complementa; dados que trafegam como dados, comportamento rico onde há regra'],1,'Escolha por contexto.'),
  explica:'DOP: dados imutáveis e transparentes (records), variantes fechadas (sealed), funções com pattern matching, estados ilegais irrepresentáveis, validação na fronteira.',
  reteste:Q('Melhor modelo para resultado de análise de crédito?',['boolean aprovado + String motivo','sealed Resultado permits Aprovado, Recusado'],1,'Sem combinações inválidas.'),
  tarefa:{texto:'Processe <b>20 eventos</b> sem nenhum alterado por outro handler.',setup:{mutavel:true},check:P=>(P.c.ok||0)>=20&&!(P.c.alterado),dica:'Troque o modelo.',ok:'Dados imutáveis.'}}],

diagnostico:[
 Q('Onde validar invariantes de um record?',['Getter','Construtor compacto','Handler','Não sei'],1,'',{skill:'records'}),
 Q('Variante nova em sealed com switch sem default: o que acontece?',['Roda','Build quebra','NPE','Não sei'],1,'',{skill:'sealed'}),
 Q('Switch de padrões sem case null recebendo null…',['default','NPE','Ignora','Não sei'],1,'',{skill:'switch'}),
 Q('Primeira regra da programação orientada a dados?',['Herança','Dados imutáveis','Reflection','Não sei'],1,'',{skill:'dop'})],

final:{pergunta:Q('Palco: Portabilidade com default, nulos, sem validação, classe mutável. O que primeiro?',['Adicionar mais logs','Tornar o modelo verificável: record com validação, switch exaustivo com cases, case null','Desligar Portabilidade'],1,'Faça o compilador e o construtor trabalharem.',{setup:{novoTipo:true,exaustivo:false,nulos:20,inv:20,compacto:false,mutavel:true},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Mantendo <b>Portabilidade, 20% de nulos e 20% de inválidos</b>: <b>20 processados</b> sem default, NPE ou dado errado.',setup:{novoTipo:true,exaustivo:false,nulos:20,inv:20,compacto:false,mutavel:true},restricao:c=>c.novoTipo&&c.nulos>=20&&c.inv>=20,
  check:P=>(P.c.ok||0)>=20&&!(P.c.silencio)&&!(P.c.npe)&&!(P.c.corromp)&&!(P.c.alterado),dica:'Quatro ajustes. Reinicie o palco.',ok:'Modelo de dados verificável.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · Status em String',partes:[['Cenário.','Proposta com status String ("APROVADA", "aprovado", "RECUSADA") e campos opcionais conforme o status.'],['Solução.','sealed interface Proposta permits EmAnalise, Aprovada, Recusada, cada uma com só os seus campos; switch exaustivo nos relatórios.','mid']]},
  {q:'Case 2 · Eventos Kafka',partes:[['Cenário.','Consumer recebe vários tipos de evento e faz if/else com instanceof.'],['Solução.','Records por evento, sealed interface Evento, switch com record patterns; deserializador (Jackson) com subtipos registrados.','mid']]},
  {q:'Case 3 · Migração Java 17 → 25',partes:[['Cenário.','Base em 17 com Lombok @Value e Visitor para hierarquias.'],['Solução.','Records nos DTOs novos, sealed + switch no lugar de Visitor onde as variantes são estáveis; migrar por pacote, com testes.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['default em switch sobre sealed','Esconde variantes novas.'],
  ['Record com coleção mutável','Use List.copyOf no construtor compacto.'],
  ['Record como entidade JPA','Não combina com proxies e mutabilidade.'],
  ['Pattern matching em tudo','Se a operação é do próprio objeto e as variantes mudam muito, polimorfismo pode ser melhor.'],
  ['Preview em produção','Exige --enable-preview e pode mudar entre versões.']]},
  {tipo:'tabela',titulo:'Polimorfismo × pattern matching',head:['Pergunta','Polimorfismo','switch sobre sealed'],rows:[['Muda mais','Variantes novas','Operações novas'],['Onde fica a lógica','Em cada classe','Numa função'],['Verificação','Método abstrato','Exaustividade']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','record · imutabilidade · instanceof com padrão'],['Dependentes','sealed · switch exaustivo · record patterns · case null · _'],['Avançados','Data-oriented programming · padrões primitivos (preview) · construtores flexíveis']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Spring por dentro”','Lab “JPA e transações” (DTOs com record)','Stream Gatherers (JDK 24)','Value classes (Valhalla), quando chegarem']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://openjdk.org/jeps/441">JEP 441 · Pattern matching para switch</a>','<a href="https://openjdk.org/jeps/440">JEP 440 · Record patterns</a>','<a href="https://openjdk.org/jeps/513">JEP 513 · Flexible constructor bodies</a>','<a href="https://openjdk.org/jeps/532">JEP 532 · Padrões primitivos (5ª preview)</a>','<a href="https://inside.java/2024/05/23/dop-v1-1-introduction/">Inside Java · Data-oriented programming</a>']}]
};
})();
