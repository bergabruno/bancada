/* Tema: SOLID em Java — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const last=(w,n)=>(w||[]).slice(-n);
const FOCO=['misto','relatório','produto','canal','regra'];
const TIPOS=['relatorio','produto','canal','regra'];
const fmtS=v=>(v<1?v.toFixed(2):v.toFixed(1)).replace('.',',')+' s';

/* ---------- simulação ---------- */
function reg(P,tipo,arqs,k,why){const s=P.s;s.n++;s.arqs+=arqs;(s.h[tipo]=s.h[tipo]||[]).push({arqs,k});if(s.h[tipo].length>10)s.h[tipo].shift();
 P.win('mud',k);P.count(k==='fail'?'regr':'mudN');P.log('mudanca',{tipo,arqs,k,why})}
function mudanca(P){const c=P.cfg;const tipo=c.foco?TIPOS[c.foco-1]:TIPOS[Math.floor(P.rand()*4)];
 if(tipo==='relatorio'||tipo==='regra'){
  if(c.srp){const alvo=tipo==='relatorio'?'rel':'svc';P.path(tipo==='relatorio'?['mud','svc','rel']:['mud','svc'],'ok',()=>{P.flash(alvo,'on');reg(P,tipo,1,'ok','classe com um motivo para mudar')});return}
  const quebra=P.rand()<.3;P.send('mud','svc',quebra?'fail':'mid',()=>{P.flash('svc',quebra?'alert':'mid');reg(P,tipo,3,quebra?'fail':'mid',quebra?'mexeu no relatório e quebrou o cálculo':'god class tocada')});return}
 if(tipo==='produto'){
  if(c.ocp){P.path(['mud','calc','strat'],'ok',()=>{P.s.strats++;reg(P,tipo,1,'ok','nova Strategy, nada existente editado')});return}
  const quebra=P.rand()<.3;P.path(['mud','calc'],quebra?'fail':'mid',()=>{P.flash('calc',quebra?'alert':'mid');reg(P,tipo,2,quebra?'fail':'mid',quebra?'novo case no switch quebrou produto existente':'switch editado')});return}
 if(tipo==='canal'){
  if(c.isp){P.path(['mud','notif','impl'],'ok',()=>reg(P,tipo,1,'ok','interface pequena, um implementador'));return}
  const quebra=P.rand()<.2;P.path(['mud','notif','impl'],quebra?'fail':'mid',()=>{P.flash('impl',quebra?'alert':'mid');reg(P,tipo,4,quebra?'fail':'mid',quebra?'implementador com stub vazio quebrou':'todos os implementadores recompilados')})}}
function operacao(P){const c=P.cfg,sub=P.rand()<.25;P.count('opN');
 P.send('strat','prod',sub&&!c.lsp?'fail':'ok',()=>{if(sub&&!c.lsp){P.count('exc');P.flash('prod','alert');P.win('ops','fail');P.log('excecao',{tipo:'UnsupportedOperationException'})}else P.win('ops','ok')})}
function teste(P){const c=P.cfg,s=P.s;const fim=(k,t)=>{s.tn++;s.tt+=t;P.win('tst',k);P.count(k==='fail'?'flaky':'tOk')};
 P.send('tst','svc','ok',()=>{if(c.dip){P.flash('svc','on');fim('ok',.02);return}
  const f=P.rand()<.15;P.send('svc','infra',f?'fail':'mid',()=>fim(f?'fail':'mid',5))})}

const palco={
 nodes:[
  {id:'tst',label:'Testes',x:.1,y:.16},{id:'svc',label:'Service',x:.36,y:.16},{id:'rel',label:'Relatório',x:.62,y:.16},{id:'infra',label:'Oracle',x:.88,y:.16},
  {id:'mud',label:'Mudanças',x:.1,y:.5},{id:'calc',label:'Cálculo',x:.36,y:.5},{id:'strat',label:'Strategies',x:.62,y:.5},{id:'prod',label:'Produção',x:.88,y:.5},
  {id:'notif',label:'Notifica',x:.36,y:.84},{id:'impl',label:'SMS/Push',x:.62,y:.84}],
 edges:[{from:'tst',to:'svc'},{from:'svc',to:'rel',show:c=>c.srp},{from:'svc',to:'infra',dash:true,bend:.4,show:c=>!c.dip},
  {from:'mud',to:'svc'},{from:'mud',to:'calc'},{from:'mud',to:'notif'},{from:'calc',to:'strat',show:c=>c.ocp},{from:'strat',to:'prod'},{from:'notif',to:'impl'}],
 defaults:{mudancas:6,foco:0,ops:6,testes:4,srp:true,ocp:true,lsp:true,isp:true,dip:true},
 controls:[
  {type:'range',key:'mudancas',label:'Pedidos de mudança/min',min:0,max:12},
  {type:'range',key:'foco',label:'Tipo de mudança',min:0,max:4,fmt:v=>FOCO[v]},
  {type:'range',key:'ops',label:'Operações em produção/min',min:0,max:12},
  {type:'range',key:'testes',label:'Testes/min',min:0,max:12},
  {type:'toggle',key:'srp',label:'S · responsabilidade única'},
  {type:'toggle',key:'ocp',label:'O · aberto/fechado'},
  {type:'toggle',key:'lsp',label:'L · substituição de Liskov'},
  {type:'toggle',key:'isp',label:'I · interfaces segregadas'},
  {type:'toggle',key:'dip',label:'D · inversão de dependência'}],
 presets:[
  {label:'Código SOLID',cfg:{}},
  {label:'Legado: tudo violado',cfg:{srp:false,ocp:false,lsp:false,isp:false,dip:false}},
  {label:'Derrubar o S (god class)',cfg:{srp:false,foco:1}},
  {label:'Derrubar o O (switch)',cfg:{ocp:false,foco:2}},
  {label:'Derrubar o L (subtipo que lança)',cfg:{lsp:false,ops:10}},
  {label:'Derrubar o I (interface gorda)',cfg:{isp:false,foco:3}},
  {label:'Derrubar o D (new Oracle)',cfg:{dip:false,testes:10}}],
 counters:[
  {key:'mC',label:'Mudanças',get:P=>P.s.n?P.s.n+' · '+(P.s.arqs/P.s.n).toFixed(1).replace('.',',')+' arq/mudança':'—',dep:['mudN','regr']},
  {key:'regr',label:'Regressões',tone:'fail'},
  {key:'exc',label:'Exceções em produção',tone:'fail'},
  {key:'tM',label:'Tempo/teste',get:P=>P.s.tn?fmtS(P.s.tt/P.s.tn):'—',dep:['tOk','flaky']},
  {key:'flaky',label:'Testes instáveis',tone:'fail'}],
 windows:[{key:'mud',label:'Últimas mudanças',size:10},{key:'ops',label:'Operações',size:10},{key:'tst',label:'Testes',size:8}],
 legend:[['ok','mudança localizada · operação ok · teste rápido'],['mid','código frágil tocado · teste lento'],['fail','regressão · exceção · teste instável']],
 configNome:'decisões de design (simulação)',
 init(P){return {n:0,arqs:0,h:{},strats:3,tn:0,tt:0}},
 tick(P){const c=P.cfg;if(c.mudancas>0)P.every('m',12/c.mudancas,()=>mudanca(P));if(c.ops>0)P.every('o',12/c.ops,()=>operacao(P));if(c.testes>0)P.every('t',12/c.testes,()=>teste(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('mud',{st:c.mudancas>0?'on':'off',sub:FOCO[c.foco]});
  P.node('svc',{st:c.srp?'on':'alert',sub:c.srp?'orquestra':'god class'});
  P.node('rel',{st:c.srp?'on':'off',sub:c.srp?'classe própria':'no Service'});
  P.node('calc',{st:c.ocp?'on':'alert',sub:c.ocp?'Map+Strategy':'switch'});
  P.node('strat',{st:c.ocp?'on':'off',sub:c.ocp?s.strats+' estratégias':'não existem'});
  P.node('prod',{st:c.lsp?'on':'alert',sub:c.lsp?'contratos ok':'Cartão lança'});
  P.node('notif',{st:c.isp?'on':'alert',sub:c.isp?'por canal':'9 métodos'});
  P.node('impl',{st:c.isp?'on':'mid',sub:c.isp?'só o que usa':'stubs vazios'});
  P.node('tst',{st:c.testes>0?'on':'off',sub:s.tn?fmtS(s.tt/s.tn)+'/teste':'—'});
  P.node('infra',{st:c.dip?'off':'mid',sub:c.dip?'atrás de interface':'new Oracle'})},
 configText(c){return [
  '// decisões de design do serviço hipotético de consignado (simulação)',
  'PropostaService: '+(c.srp?'orquestra; RelatorioProposta e CalculoParcela separados':'GOD CLASS: cálculo + relatório + e-mail + SQL'),
  'CalculoParcela: '+(c.ocp?'Map<TipoProduto, RegraParcela> (Strategy)':'switch (tipoProduto) { case INSS: … case PRIVADO: … }'),
  'Emprestimo.renegociar(): '+(c.lsp?'só em Renegociavel; CartaoBeneficio não herda':'CartaoBeneficio extends Emprestimo → throw UnsupportedOperationException'),
  'Notificador: '+(c.isp?'NotificaSms, NotificaPush… (1 método cada)':'interface Notificador { sms(); email(); push(); whatsapp(); … 9 métodos }'),
  'PropostaService(repo): '+(c.dip?'depende de PropostaRepository (interface)':'this.repo = new OracleRepo(DataSourceFixo.get())'),
  '// carga (simulação)',
  'mudancas_por_min: '+c.mudancas+'   # tipo: '+FOCO[c.foco],
  'operacoes_por_min: '+c.ops,
  'testes_por_min: '+c.testes].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.n)t.push(`${s.n} mudança(s), média de <b>${(s.arqs/s.n).toFixed(1).replace('.',',')}</b> arquivo(s) tocado(s) por mudança${P.c.regr?`, <b>${P.c.regr}</b> com regressão em algo que não era o alvo`:''}.`);
  if(!c.srp)t.push('A god class concentra motivos para mudar: relatório e regra brigam no mesmo arquivo.');
  if(!c.ocp)t.push('Produto novo edita o switch existente, e cada edição arrisca os produtos antigos.');
  if(P.c.exc)t.push(`<b>${P.c.exc}</b> UnsupportedOperationException em produção: um subtipo não honra o contrato da classe-mãe.`);
  if(!c.isp)t.push('Canal novo muda a interface gorda e obriga todos os implementadores a mudar.');
  if(s.tn)t.push(`Testes: ${fmtS(s.tt/s.tn)} por teste${P.c.flaky?`, ${P.c.flaky} instável(is) por depender do Oracle`:''}.`);
  return t.join(' ')||'Tudo localizado: cada mudança toca um lugar, sem efeito colateral.'}
};

/* ---------- código antes/depois (hipotético, regras públicas) ---------- */
const S0=`// ANTES: uma classe, cinco motivos para mudar
class PropostaService {
  BigDecimal calcularParcela(Proposta p) { ... }      // regra
  String gerarRelatorioCsv(List<Proposta> ps) { ... } // formato
  void enviarEmail(Proposta p) { ... }                // canal
  void salvar(Proposta p) { jdbc.update("INSERT ...") } // persistência
}`;
const S1=`// DEPOIS: cada classe responde a um “ator” (quem pede a mudança)
class CalculoParcela      { BigDecimal calcular(Proposta p) { ... } }   // negócio
class RelatorioPropostas  { String csv(List<Proposta> ps) { ... } }     // backoffice
class AvisoProposta       { void avisar(Proposta p) { ... } }           // atendimento
+ class PropostaService {   // só orquestra
+   Decisao contratar(Proposta p) { var parcela = calculo.calcular(p); ... }
+ }`;
const O0=`// ANTES: todo produto novo edita esta classe
BigDecimal taxaMaxima(Proposta p) {
  switch (p.tipo()) {
    case INSS:    return TETO_INSS;      // teto definido pelo CNPS (varia)
    case PUBLICO: return tetoDoConvenio(p);
    case PRIVADO: return politicaPrivado(p);
~   // case CARTAO_BENEFICIO: … ← editar aqui pode quebrar os de cima
  }
}`;
const O1=`// DEPOIS: aberto para extensão, fechado para modificação
interface RegraTaxa { TipoProduto tipo(); BigDecimal taxaMaxima(Proposta p); }

@Component class RegraTaxaInss    implements RegraTaxa { ... }
@Component class RegraTaxaPublico implements RegraTaxa { ... }
+ @Component class RegraTaxaCartaoBeneficio implements RegraTaxa { ... } // nova classe

class CalculoTaxa {
  private final Map<TipoProduto, RegraTaxa> regras;   // Spring injeta todas
  CalculoTaxa(List<RegraTaxa> rs) { regras = rs.stream().collect(toMap(RegraTaxa::tipo, r -> r)); }
  BigDecimal taxaMaxima(Proposta p) { return regras.get(p.tipo()).taxaMaxima(p); }
}`;
const L0=`// ANTES: herança por reaproveitamento
class Emprestimo { void renegociar(int novoPrazo) { ... } }

class CartaoBeneficio extends Emprestimo {
~ @Override void renegociar(int novoPrazo) {
~   throw new UnsupportedOperationException("cartão não renegocia");
~ }
}
// em produção: for (Emprestimo e : contratos) e.renegociar(84);  → exceção em runtime`;
const L1=`// DEPOIS: o tipo só promete o que cumpre
sealed interface Contrato permits Emprestimo, CartaoBeneficio { Dinheiro saldo(); }
interface Renegociavel { void renegociar(int novoPrazo); }

final class Emprestimo implements Contrato, Renegociavel { ... }
final class CartaoBeneficio implements Contrato { ... }   // não promete renegociar

+ contratos.stream().filter(Renegociavel.class::isInstance)
+          .map(Renegociavel.class::cast).forEach(r -> r.renegociar(84));`;
const I0=`// ANTES: interface gorda
interface Notificador {
  void sms(String tel, String msg);  void email(String to, String msg);
  void push(String token, String msg); void whatsapp(String tel, String msg);
  void carta(Endereco e, String msg); /* … mais 4 */
}
~ class NotificadorSms implements Notificador {
~   public void email(String to, String msg) { /* não usa */ } // 8 stubs vazios
~ }`;
const I1=`// DEPOIS: interfaces pelo que o cliente usa
interface EnviaSms   { void sms(Telefone t, Mensagem m); }
interface EnviaPush  { void push(TokenDispositivo t, Mensagem m); }
+ interface EnviaWhatsapp { void whatsapp(Telefone t, Mensagem m); }  // canal novo: só quem usa muda

class AvisoProposta {
  AvisoProposta(EnviaSms sms) { ... }   // depende só do que precisa
}`;
const D0=`// ANTES: política depende de detalhe
class PropostaService {
~ private final OracleRepo repo = new OracleRepo(DataSourceFixo.get());
~ private final SmtpClient smtp = new SmtpClient("smtp.interno", 25);
}
// teste: precisa de Oracle e SMTP de pé (lento e instável)`;
const D1=`// DEPOIS: os dois dependem de abstração; o Spring injeta
class PropostaService {
  private final PropostaRepository repo;  // interface do lado da política
  private final AvisoProposta aviso;
+ PropostaService(PropostaRepository repo, AvisoProposta aviso) { ... }
}
// teste: new PropostaService(new PropostaRepositoryEmMemoria(), avisoFake)`;

window.TEMA={
id:'solid',titulo:'SOLID em Java: antes, depois e consequências',curto:'SOLID',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring). Domínio de exemplo hipotético (consignado com produtos públicos: INSS, servidor público, privado, cartão benefício); números do palco são um modelo ilustrativo.',
palco,
inicio:{titulo:'Cinco princípios para o código aguentar mudança',
 lead:'SOLID é um conjunto de cinco princípios de design orientado a objetos, organizados por Robert C. Martin (o acrônimo é de Michael Feathers, por volta de 2004). Não são regras de estilo: cada um ataca um jeito específico de uma mudança se espalhar pelo código.',
 pontos:[['S · Single Responsibility','Uma classe deve ter um só motivo para mudar, ou seja, responder a um só ator (quem pede a mudança).'],
  ['O · Open/Closed','Aberto para extensão, fechado para modificação: comportamento novo entra como código novo, não como edição do que funciona.'],
  ['L · Liskov Substitution','Subtipo tem de poder substituir o tipo-base sem surpreender quem chama (Barbara Liskov, 1987).'],
  ['I · Interface Segregation','Nenhum cliente deve depender de métodos que não usa.'],
  ['D · Dependency Inversion','Política de alto nível não depende de detalhe; os dois dependem de abstração.']]},
labIntro:'Cada pedido de mudança vira um token. Com o princípio ligado, a mudança toca um lugar; desligado, toca vários e às vezes quebra o que não era alvo. Use “Tipo de mudança” para focar um princípio.',

context:[
 {titulo:'O legado: tudo junto',cfg:{srp:false,ocp:false,lsp:false,isp:false,dip:false,mudancas:8,ops:6,testes:4},
  texto:'Um serviço hipotético de propostas: uma classe com cálculo, relatório, e-mail e SQL; um switch por produto; herança por reaproveitamento. Funciona, até alguém pedir uma mudança.',olhe:'tokens violetas e vermelhos e o número de arquivos por mudança.',foco:['svc','calc']},
 {titulo:'S: separar por ator',cfg:{srp:true,ocp:false,lsp:false,isp:false,dip:false,foco:1,mudancas:8},
  texto:'O backoffice pede outra coluna no relatório. Antes, isso mexia na classe que calcula parcela. Separando por quem pede a mudança, o relatório vira uma classe própria.',olhe:'mudanças de relatório indo direto ao nó Relatório, sem tocar o Service.',foco:['svc','rel']},
 {titulo:'O: produto novo sem editar o antigo',cfg:{srp:true,ocp:true,lsp:false,isp:false,dip:false,foco:2,mudancas:8},
  texto:'Cartão benefício entra como uma nova Strategy. O switch some; INSS, público e privado não são tocados.',olhe:'o contador de estratégias subindo e nenhuma regressão.',foco:['calc','strat']},
 {titulo:'L: o subtipo que mente',cfg:{srp:true,ocp:true,lsp:false,isp:false,dip:false,foco:0,mudancas:2,ops:10},
  texto:'CartaoBeneficio herda de Emprestimo e lança exceção em renegociar(). Compila, passa no review e explode no lote noturno de renegociação.',olhe:'tokens vermelhos chegando em Produção.',foco:['strat','prod']},
 {titulo:'I e D: dependências pequenas e abstratas',cfg:{srp:true,ocp:true,lsp:true,isp:true,dip:false,foco:3,mudancas:6,ops:4,testes:10},
  texto:'Interfaces por canal acabam com os stubs vazios. Mas o Service ainda faz <code>new OracleRepo()</code>: todo teste vai ao banco.',olhe:'o arco tracejado até o Oracle e os testes lentos.',foco:['svc','infra','tst']},
 {titulo:'Tudo ligado',cfg:{mudancas:8,ops:6,testes:8},
  texto:'Cada mudança toca um lugar, subtipos honram contratos, testes rodam em centésimos com dublês. O custo: mais tipos e indireção, que só se paga onde há mudança de verdade.',olhe:'as três janelas azuis.',foco:['svc','calc','notif']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Por que existe','<p>Código que muda muito apodrece de jeitos previsíveis: rigidez (uma mudança puxa outras), fragilidade (quebra longe de onde se mexeu), imobilidade (não dá para reaproveitar). Os cinco princípios são respostas a esses sintomas, reunidas por Robert C. Martin no artigo “Design Principles and Design Patterns” (2000).</p>'],
  ['O que não é','<p>Não é meta de qualidade em si nem checklist de code review. Aplicar SOLID onde nada muda gera interface para tudo, factories sem motivo e classes de 5 linhas. O critério é: <b>essa mudança é provável?</b></p>'],
  ['Origem de cada letra','<ul><li><b>S</b>: Martin; reformulado em 2014 como “um ator”.</li><li><b>O</b>: Bertrand Meyer (1988), na versão por herança; Martin popularizou a versão por polimorfismo/abstração.</li><li><b>L</b>: Barbara Liskov (1987), formalizado com Jeannette Wing (1994).</li><li><b>I</b> e <b>D</b>: Martin, anos 1990.</li></ul>'],
  ['Relação com hexagonal e patterns','<p>O D aplicado à fronteira do sistema é a porta de saída da arquitetura hexagonal. O O costuma ser implementado com Strategy, Template Method ou Decorator. O I gera as portas pequenas.</p>'],
  ['Trilha de 30 min por dia (6 dias)','<ol><li>Contexto.</li><li>Passos: S e O.</li><li>Passos: L, I e D.</li><li>Lab: derrube um princípio por vez.</li><li>Cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'tabela',titulo:'Sintoma → princípio',head:['Sintoma no código','Princípio violado','Consequência'],rows:[
  ['Classe de 2 mil linhas que todo PR toca','S','Conflito de merge e regressão em funcionalidade vizinha'],
  ['switch/if por tipo repetido em vários lugares','O','Tipo novo exige caçar todos os switches; esquecer um é bug'],
  ['<code>throw new UnsupportedOperationException()</code> em override','L','Erro só em runtime, no chamador que confiou no tipo-base'],
  ['Implementações com métodos vazios','I','Mudança na interface recompila e reabre todos os implementadores'],
  ['<code>new</code> de infraestrutura dentro da regra','D','Teste lento e instável; troca de infra mexe na regra']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['S = “faz uma coisa só”','“Fazer uma coisa” é sobre funções. O S é sobre <b>motivos para mudar</b>: quem pede a mudança.'],
  ['O = nunca editar código','Bug se corrige editando. O O fala de <b>extensão de comportamento</b> prevista.'],
  ['L = herança é ruim','L diz quando herança é válida: o subtipo cumpre o contrato (pré-condições não mais fortes, pós-condições não mais fracas).'],
  ['D = injeção de dependência','DI (Spring) é um mecanismo. DIP é sobre <b>quem é dono da abstração</b>: o lado da política.']]}],

passosCfg:{mudancas:4,ops:4,testes:3},
passos:[
 {titulo:'S e O',intro:'Antes → depois em Java, com o que acontece quando chega a mudança.',passos:[
  {t:'S · antes: god class',d:'Quatro atores (negócio, backoffice, atendimento, DBA) pedem mudanças na mesma classe.',code:S0,foco:['svc'],caminho:['mud','svc'],tipo:'mid',estado:['1 classe, 4 motivos','cada PR toca o arquivo de todos']},
  {t:'S · depois: uma classe por ator',d:'O Service só orquestra. Mudança no relatório não reabre o cálculo.',code:S1,hl:'auto',foco:['svc','rel'],caminho:['mud','svc','rel']},
  {t:'O · antes: switch por produto',d:'Produto novo = editar a classe que já funciona para os outros.',code:O0,hl:'auto',foco:['calc'],caminho:['mud','calc'],tipo:'mid'},
  {t:'O · depois: Strategy + Map',d:'Produto novo = classe nova anotada com @Component. O Spring injeta a lista; o cálculo não muda.',code:O1,hl:'auto',foco:['calc','strat'],caminho:['mud','calc','strat'],gate:'teste de contrato comum a todas as RegraTaxa'}]},
 {titulo:'L, I e D',passos:[
  {t:'L · antes: subtipo que lança',d:'Compila, passa no review e quebra o chamador que confiou em Emprestimo.',code:L0,hl:'auto',foco:['strat','prod'],caminho:['strat','prod'],tipo:'fail'},
  {t:'L · depois: prometa só o que cumpre',d:'Capacidade opcional vira interface separada. <code>sealed</code> (Java 17+) deixa explícito quem pode implementar Contrato.',code:L1,hl:'auto',foco:['prod'],caminho:['strat','prod']},
  {t:'I · antes: interface gorda',d:'Canal novo muda a interface e reabre todos os implementadores.',code:I0,hl:'auto',foco:['notif','impl'],caminho:['mud','notif','impl'],tipo:'mid'},
  {t:'I · depois: interface pelo cliente',d:'Cada cliente depende só do método que usa.',code:I1,hl:'auto',foco:['notif','impl'],caminho:['mud','notif','impl']},
  {t:'D · antes: new de infraestrutura',d:'A regra conhece Oracle e SMTP. Teste = banco de pé.',code:D0,hl:'auto',foco:['svc','infra'],caminho:['tst','svc','infra'],tipo:'mid'},
  {t:'D · depois: abstração do lado da política',d:'Construtor recebe interfaces; o teste passa fakes; o Spring injeta as reais.',code:D1,hl:'auto',foco:['tst','svc'],caminho:['tst','svc']}]}],

cenarios:[
 Q('God class e o backoffice pede 3 mudanças no relatório. O que acontece com o cálculo de parcela?',['Nada, são métodos diferentes','Às vezes quebra: mesmo arquivo, mesmos campos, mesmo PR','Fica mais rápido','O compilador impede'],1,
  'Métodos diferentes na mesma classe compartilham estado, imports e testes. Mudança de um ator vaza para o outro.',
  {titulo:'Relatório na god class',situacao:'S desligado, só mudanças de relatório.',skill:'srp',setup:{srp:false,foco:1,mudancas:10,ops:0,testes:0},rotulo:'god class',
   ate:P=>P.s.n>=6,tempo:12,resultado:P=>`${P.s.n} mudança(s), ${(P.s.arqs/P.s.n).toFixed(1)} arq/mudança, ${P.c.regr||0} regressão(ões).`,
   erros:['Dividir por camada técnica (Util, Helper) em vez de por ator.','Achar que S significa “métodos pequenos”.']}),
 Q('Switch por produto e entram produtos novos. O risco está…',['Só no produto novo','Nos produtos antigos, porque o switch que os atende foi editado','Em lugar nenhum','No banco'],1,
  'Editar o que funciona é o risco que o O evita. Com Strategy, o código antigo nem é aberto.',
  {titulo:'Switch por produto',situacao:'O desligado; mudanças de produto.',skill:'ocp',setup:{ocp:false,foco:2,mudancas:10,ops:0,testes:0},rotulo:'switch',
   ate:P=>(P.c.regr||0)>=2,tempo:14,resultado:P=>`${P.c.regr||0} regressão(ões) em produtos existentes.`,
   erros:['Criar Strategy para algo que tem um tipo só e nunca terá outro.','Esquecer que o switch costuma estar repetido em 4 lugares.']}),
 Q('CartaoBeneficio herda de Emprestimo e lança exceção em renegociar(). Quando o erro aparece?',['Na compilação','No code review','Em produção, no chamador que iterou sobre Emprestimo','Nunca'],2,
  'Violação de Liskov compila. O erro aparece longe, em quem confiou no contrato do tipo-base.',
  {titulo:'Subtipo que lança',situacao:'L desligado; lote de renegociação rodando.',skill:'lsp',setup:{lsp:false,ops:12,mudancas:0,testes:0},rotulo:'Liskov violado',
   ate:P=>(P.c.exc||0)>=2,tempo:14,resultado:P=>`${P.c.exc||0} exceção(ões) em ${P.c.opN||0} operação(ões).`,
   erros:['Corrigir com instanceof no chamador: espalha o conhecimento do subtipo.','Achar que herança é sempre “é um”: quadrado não é retângulo mutável.']}),
 Q('Interface Notificador com 9 métodos e entra o canal WhatsApp. Quantos arquivos mudam?',['1','Todos os implementadores, com mais um stub vazio','Nenhum','Só a interface'],1,
  'Interface gorda acopla clientes e implementadores que não têm nada a ver com o canal novo.',
  {titulo:'Interface gorda',situacao:'I desligado; mudanças de canal.',skill:'isp',setup:{isp:false,foco:3,mudancas:10,ops:0,testes:0},rotulo:'interface gorda',
   ate:P=>P.s.n>=5,tempo:12,resultado:P=>`Média de ${(P.s.arqs/Math.max(1,P.s.n)).toFixed(1)} arquivos por mudança de canal.`,
   erros:['Uma interface por método em tudo: fragmentação sem cliente real.','Default methods vazios para “resolver” a interface gorda.']}),
 Q('Service faz new OracleRepo(). Como ficam os testes da regra?',['Rápidos','Lentos (segundos) e às vezes instáveis','Não compilam','Iguais'],1,
  'Sem abstração, não há onde plugar um fake. O teste da regra vira teste de integração com o banco.',
  {titulo:'new de infraestrutura',situacao:'D desligado.',skill:'dip',setup:{dip:false,testes:12,mudancas:0,ops:0},rotulo:'new OracleRepo()',
   ate:P=>P.s.tn>=5,tempo:10,resultado:P=>`${P.s.tn} teste(s), ${fmtS(P.s.tt/Math.max(1,P.s.tn))} cada, ${P.c.flaky||0} instável(is).`,
   erros:['Mockar o OracleRepo concreto com Mockito e chamar isso de DIP.','Criar interface que espelha o JDBC: a abstração deve falar a língua da política.']}),
 Q('Legado com tudo violado. Qual sintoma aparece primeiro em produção?',['Testes lentos','Exceções do subtipo que não honra o contrato','Arquivos demais por mudança','Nenhum'],1,
  'Os outros custam tempo de desenvolvimento; o L custa incidente.',
  {titulo:'Legado completo',situacao:'Todos os princípios desligados.',skill:'lsp',setup:{srp:false,ocp:false,lsp:false,isp:false,dip:false,mudancas:8,ops:8,testes:4},rotulo:'legado',
   ate:P=>(P.c.exc||0)>=2,tempo:10,resultado:P=>`${P.c.exc||0} exceção(ões), ${P.c.regr||0} regressão(ões), ${P.s.n} mudança(s).`,
   erros:['Refatorar tudo de uma vez: comece pelo que dá incidente e pelo que muda mais.']})],

skills:[
 {id:'srp',nome:'S · Responsabilidade única',curto:'S',
  main:Q('God class com mudanças de relatório. Quantos arquivos cada mudança toca no palco?',['1','~3, e às vezes quebra o cálculo','0'],1,'Motivos de mudança misturados.',
   {setup:{srp:false,foco:1,mudancas:10,ops:0,testes:0},rotulo:'god class',ate:P=>P.s.n>=4,tempo:10,resultado:P=>`${(P.s.arqs/Math.max(1,P.s.n)).toFixed(1)} arq/mudança.`}),
  nar:Q('Qual é o melhor critério para separar responsabilidades?',['Número de linhas','Quem pede a mudança (ator)','Camada técnica'],1,'Um ator, um módulo.'),
  devil:Q('Separar tudo em classes de 10 linhas não é sempre melhor?',['É','Não: fragmenta o que muda junto; o critério é ator, não tamanho','Só em microsserviços'],1,'Coesão: o que muda junto fica junto.'),
  explica:'<b>S</b>: um módulo deve responder a <b>um ator</b>. Relatório (backoffice), cálculo (negócio) e e-mail (atendimento) mudam por razões diferentes e em datas diferentes: separados, uma mudança não reabre as outras.',
  reteste:Q('PropostaService calcula parcela e gera CSV. O backoffice pede outra coluna. Risco?',['Nenhum','Mexer no arquivo do cálculo e quebrá-lo','Só de performance'],1,'Mesmo arquivo, mesmo PR, mesmo risco.'),
  tarefa:{texto:'Só mudanças de relatório chegando. Faça as <b>últimas 6 mudanças</b> tocarem <b>um arquivo cada</b>, sem regressão.',setup:{srp:false,foco:1,mudancas:10,ops:0,testes:0},restricao:c=>c.foco===1&&c.mudancas>=4,
   check:P=>{const h=last(P.s.h.relatorio,6);return h.length===6&&h.every(x=>x.arqs===1&&x.k==='ok')},dica:'Quem pede essas mudanças? Dê a ele uma classe.',ok:'Um ator, uma classe.'}},
 {id:'ocp',nome:'O · Aberto/fechado',curto:'O',
  main:Q('Switch por produto e produtos novos chegando. O que aparece?',['Nada','Regressões em produtos antigos','Exceções do Liskov'],1,'Editar o que funciona.',
   {setup:{ocp:false,foco:2,mudancas:10,ops:0,testes:0},rotulo:'switch',ate:P=>(P.c.regr||0)>=1,tempo:12,resultado:P=>`${P.c.regr||0} regressão(ões).`}),
  nar:Q('Qual padrão costuma implementar o O num cálculo por tipo?',['Singleton','Strategy','Builder'],1,'Uma implementação por tipo, escolhida por mapa.'),
  devil:Q('Então todo if deve virar Strategy?',['Sim','Não: só onde a variação é provável e se repete; um if estável é mais simples','Só ifs com mais de 3 ramos'],1,'Extensão prevista, não especulativa.'),
  explica:'<b>O</b>: comportamento novo entra como <b>código novo</b>. Com <code>interface RegraTaxa</code> + <code>Map&lt;TipoProduto, RegraTaxa&gt;</code> injetado pelo Spring, um produto novo é uma classe nova; INSS, público e privado não são reabertos.',
  reteste:Q('Com Strategy, onde está o risco ao incluir um produto?',['Nos produtos antigos','Na classe nova (e num teste de contrato comum)','No switch'],1,'O risco fica localizado.'),
  tarefa:{texto:'Só mudanças de produto. Faça as <b>últimas 5</b> entrarem como <b>classe nova</b>, sem regressão.',setup:{ocp:false,foco:2,mudancas:10,ops:0,testes:0},restricao:c=>c.foco===2,
   check:P=>{const h=last(P.s.h.produto,5);return h.length===5&&h.every(x=>x.arqs===1&&x.k==='ok')},dica:'O cálculo não deveria precisar ser aberto.',ok:'Produto novo, código antigo intocado.'}},
 {id:'lsp',nome:'L · Substituição de Liskov',curto:'L',
  main:Q('Subtipo que lança em renegociar(). Onde o palco mostra o erro?',['Em Mudanças','Em Produção','Nos Testes'],1,'Compila e explode em runtime.',
   {setup:{lsp:false,ops:12,mudancas:0,testes:0},rotulo:'Liskov',ate:P=>(P.c.exc||0)>=2,tempo:8,resultado:P=>`${P.c.exc||0} exceção(ões).`}),
  nar:Q('Um subtipo pode exigir pré-condição mais forte que o tipo-base?',['Pode','Não: quem chama confiou no contrato do tipo-base','Só com @Override'],1,'Pré-condição não fica mais forte; pós-condição não fica mais fraca.'),
  devil:Q('Resolve colocar <code>if (e instanceof CartaoBeneficio)</code> no lote?',['Resolve','Esconde: espalha o conhecimento do subtipo e quebra de novo no próximo','É o padrão'],1,'Corrija o tipo, não o chamador.'),
  explica:'<b>L</b>: onde se espera o tipo-base, qualquer subtipo funciona sem surpresa. Se um subtipo não cumpre um método, ele <b>não é</b> aquele tipo: separe a capacidade (<code>Renegociavel</code>) e use composição ou <code>sealed</code>.',
  reteste:Q('Quadrado extends Retângulo mutável com setLargura. Problema?',['Nenhum','setLargura muda a altura também e quebra quem esperava retângulo','Só visual'],1,'O exemplo clássico de violação.'),
  tarefa:{texto:'Lote de renegociação rodando. Faça as <b>últimas 10 operações</b> saírem sem exceção, <b>sem reduzir as operações</b>.',setup:{lsp:false,ops:12,mudancas:0,testes:0},restricao:c=>c.ops>=8,
   check:P=>{const w=last(P.w.ops,10);return w.length===10&&!w.includes('fail')},dica:'O problema está no tipo, não no lote.',ok:'Cada tipo promete só o que cumpre.'}},
 {id:'isp',nome:'I · Interfaces segregadas',curto:'I',
  main:Q('Interface gorda e canal novo. Quantos arquivos a mudança toca?',['1','~4: todos os implementadores','0'],1,'Todos dependem de tudo.',
   {setup:{isp:false,foco:3,mudancas:10,ops:0,testes:0},rotulo:'interface gorda',ate:P=>P.s.n>=3,tempo:8,resultado:P=>`${(P.s.arqs/Math.max(1,P.s.n)).toFixed(1)} arq/mudança.`}),
  nar:Q('Quem deve definir o tamanho de uma interface?',['O implementador','O cliente que a usa','O framework'],1,'Interface pelo uso.'),
  devil:Q('Default methods vazios na interface gorda não resolvem?',['Resolvem','Escondem: o cliente ainda vê métodos que não usa e o implementador pode “esquecer” de implementar','Sim, é Java 8+'],1,'O acoplamento continua.'),
  explica:'<b>I</b>: nenhum cliente deve depender de métodos que não usa. Interfaces pequenas, pelo que cada cliente precisa (<code>EnviaSms</code>, <code>EnviaPush</code>). Canal novo = interface nova + quem usa.',
  reteste:Q('NotificadorSms tem 8 métodos vazios. Qual princípio?',['S','I','O'],1,'Interface maior que o uso.'),
  tarefa:{texto:'Só mudanças de canal. Faça as <b>últimas 5</b> tocarem <b>um arquivo cada</b>.',setup:{isp:false,foco:3,mudancas:10,ops:0,testes:0},restricao:c=>c.foco===3,
   check:P=>{const h=last(P.s.h.canal,5);return h.length===5&&h.every(x=>x.arqs===1&&x.k==='ok')},dica:'Quem usa SMS não deveria saber que WhatsApp existe.',ok:'Interface do tamanho do cliente.'}},
 {id:'dip',nome:'D · Inversão de dependência',curto:'D',
  main:Q('Service com new OracleRepo(). Como ficam os testes?',['Centésimos','Segundos e instáveis','Não rodam'],1,'Teste da regra vai ao banco.',
   {setup:{dip:false,testes:12,mudancas:0,ops:0},rotulo:'new Oracle',ate:P=>P.s.tn>=4,tempo:8,resultado:P=>`${fmtS(P.s.tt/Math.max(1,P.s.tn))} por teste.`}),
  nar:Q('Quem é o “dono” da interface PropostaRepository no DIP?',['O módulo de infraestrutura','O módulo da política (regra)','O Spring'],1,'A abstração fica do lado de quem precisa.'),
  devil:Q('Usamos @Autowired em tudo, então já seguimos o DIP, certo?',['Certo','Não: DI é mecanismo; se a regra depende de OracleRepo concreto, a dependência ainda aponta para o detalhe','Só se for por construtor'],1,'DIP é direção da dependência, não anotação.'),
  explica:'<b>D</b>: alto nível (regra) e baixo nível (Oracle, SMTP) dependem de <b>abstrações</b>, e a abstração pertence ao lado da política. O Spring só faz a ligação; o teste passa fakes pelo construtor.',
  reteste:Q('Trocar Oracle por Postgres com DIP toca…',['A regra','Só a implementação do repositório e a configuração','Os testes da regra'],1,'Detalhe muda sem tocar política.'),
  tarefa:{texto:'Faça os <b>últimos 6 testes</b> ficarem rápidos e estáveis (azuis), sem reduzir os testes.',setup:{dip:false,testes:12,mudancas:0,ops:0},restricao:c=>c.testes>=6,
   check:P=>{const w=last(P.w.tst,6);return w.length===6&&w.every(x=>x==='ok')},dica:'O teste precisa de um lugar para plugar um fake.',ok:'Regra testada sem infraestrutura.'}}],

diagnostico:[
 Q('Uma classe com relatório e cálculo viola principalmente…',['O','S','L','I','Não sei'],1,'',{skill:'srp'}),
 Q('Produto novo exige editar um switch existente. Princípio?',['O','D','I','L','Não sei'],0,'',{skill:'ocp'}),
 Q('Override que lança UnsupportedOperationException viola…',['S','L','D','I','Não sei'],1,'',{skill:'lsp'}),
 Q('Implementação com 8 métodos vazios indica violação de…',['I','O','S','D','Não sei'],0,'',{skill:'isp'}),
 Q('Regra de negócio com new OracleRepo() viola…',['L','D','I','S','Não sei'],1,'',{skill:'dip'})],

final:{pergunta:Q('Legado com tudo violado e um lote de renegociação quebrando em produção. Qual princípio você ataca <b>primeiro</b>?',['S, porque a god class é o maior arquivo','L, porque é o único que está gerando incidente agora','D, para os testes ficarem rápidos','I'],1,'Incidente primeiro; depois o que mais muda (S, O); depois testabilidade (D) para refatorar com segurança.',
  {setup:{srp:false,ocp:false,lsp:false,isp:false,dip:false,mudancas:8,ops:8,testes:4},rotulo:'legado',tempo:4}),
 tarefa:{texto:'Recupere o serviço com carga mista: <b>últimas 8 mudanças</b> localizadas (azuis), <b>últimas 10 operações</b> sem exceção e <b>últimos 5 testes</b> rápidos.',
  setup:{srp:false,ocp:false,lsp:false,isp:false,dip:false,mudancas:10,ops:10,testes:8,foco:0},restricao:c=>c.foco===0&&c.mudancas>=6,
  check:P=>{const m=last(P.w.mud,8),o=last(P.w.ops,10),t=last(P.w.tst,5);return m.length===8&&m.every(x=>x==='ok')&&o.length===10&&!o.includes('fail')&&t.length===5&&t.every(x=>x==='ok')},
  dica:'Os cinco princípios ligados, com a carga mista.',ok:'Mudança localizada, contratos honrados, testes rápidos.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários construídos para estudo; não são casos reais documentados.',itens:[
  ['Case 1 · Relatório que quebrava o cálculo','<p><b>Contexto.</b> <code>PropostaService</code> com 1.800 linhas. <b>Problema.</b> Toda mudança de CSV gera regressão em parcela. <b>Objetivo.</b> Isolar o relatório. <b>Restrições.</b> Sem mudar o contrato HTTP. <b>Solução.</b> Teste de caracterização do CSV; extrair <code>RelatorioPropostas</code> (Extract Class); Service delega. <b>Alternativa.</b> Reescrever o Service (risco alto). <b>Resultado.</b> PRs de relatório deixam de tocar o cálculo. <b>Aprendizado.</b> Comece o S pela costura com mais conflito de merge.</p>'],
  ['Case 2 · Produto novo no consignado','<p><b>Contexto.</b> Três produtos (INSS, público, privado) e um quarto chegando (cartão benefício). <b>Problema.</b> O switch de taxa está repetido no cálculo, na validação e no relatório. <b>Solução.</b> <code>interface RegraProduto</code> com taxa, prazo e validação; uma classe por produto; mapa injetado; teste de contrato que toda RegraProduto deve passar. <b>Decisão.</b> Um único lugar sabe o que é cada produto. <b>Trade-off.</b> Mais classes; em troca, produto novo sem reabrir os antigos.</p>'],
  ['Case 3 · Hierarquia de contratos e um lote noturno','<p><b>Contexto.</b> <code>Emprestimo</code> com subclasses para refinanciamento, portabilidade e cartão. <b>Problema.</b> Lotes iteram sobre <code>Emprestimo</code> e cada subclasse ignora ou lança em métodos diferentes. <b>Restrições.</b> Persistência JPA com herança SINGLE_TABLE já em produção. <b>Solução.</b> Separar capacidades (Renegociavel, Portavel) como interfaces; manter a entidade JPA como modelo de persistência e criar o modelo de domínio com <code>sealed</code>; lotes filtram por capacidade. <b>Alternativa.</b> instanceof nos lotes (rápido, frágil). <b>Aprendizado.</b> Herança para reaproveitar código é a origem mais comum de violação de L.</p>']]}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'acordeao',titulo:'Excessos (o lado ruim do SOLID mal aplicado)',itens:[
   ['Interface para toda classe','<code>FooService</code> + <code>FooServiceImpl</code> sem segunda implementação nem fronteira: indireção sem ganho.'],
   ['Strategy especulativa','Variação que “um dia pode vir”. YAGNI: espere o segundo caso.'],
   ['Fragmentação','Classes de 5 linhas que sempre mudam juntas: baixa coesão disfarçada de S.'],
   ['DIP sem dono','Interface no módulo de infraestrutura, espelhando JDBC: a dependência continua apontando para o detalhe.']]},
  {tipo:'tabela',titulo:'SOLID × outros princípios',head:['Princípio','Foco','Tensão com SOLID'],rows:[
   ['DRY','Não duplicar conhecimento','Juntar código de atores diferentes “porque é parecido” viola S'],
   ['KISS / YAGNI','Simplicidade, não antecipar','Equilibra O e I: estenda quando a variação existir'],
   ['Lei de Demeter','Falar só com vizinhos','Complementa D e I'],
   ['Composição > herança (GoF)','Preferir composição','Evita a maioria das violações de L'],
   ['CUPID (Dan North, 2022)','Propriedades: composable, Unix philosophy, predictable, idiomatic, domain-based','Crítica: SOLID como regras vs. propriedades desejáveis']]},
  {tipo:'classificar',titulo:'Qual letra? (classifique)',intro:'Toque para ver.',itens:[
   ['Interface Repository com 30 métodos usada por um cliente que lê 1','I','Cliente depende do que não usa.'],
   ['Classe que formata JSON e calcula juros','S','Dois atores.'],
   ['ReadOnlyList.add() lança exceção','L','Subtipo não honra o contrato de List.'],
   ['if (tipo == X) espalhado em 5 classes','O','Tipo novo exige editar todas.'],
   ['Regra que instancia HttpClient do parceiro','D','Política depende de detalhe.']]}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Coesão · Acoplamento · Polimorfismo · Contrato (pré e pós-condição)'],
  ['SOLID','S (ator) · O (extensão) · L (substituição) · I (interface pelo cliente) · D (abstração do lado da política)'],
  ['Aplicação','Strategy · Template Method · Decorator · Injeção por construtor · sealed interfaces (Java 17+)'],
  ['Arquitetura','Hexagonal (D na fronteira) · Clean Architecture · Modularização'],
  ['Próximos labs','Design patterns · Testes · Hexagonal']]},
 {tipo:'lista',titulo:'Referências',itens:['Robert C. Martin, “Design Principles and Design Patterns” (2000) e <i>Clean Architecture</i> (2017)','Robert C. Martin, “The Single Responsibility Principle” (blog, 2014)','Barbara Liskov, “Data Abstraction and Hierarchy” (1987); Liskov & Wing (1994)','Bertrand Meyer, <i>Object-Oriented Software Construction</i> (1988)','Dan North, “CUPID — for joyful coding” (2022)']}]
};
})();
