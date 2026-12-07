/* Tema: Design patterns do dia a dia em Java — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const last=(w,n)=>(w||[]).slice(-n);
const FOCO=['misto','produto novo','correção comum','API legada muda','novo interessado'];
const TIPOS=['produto','correcao','api','interessado'];

/* ---------- simulação ---------- */
function fimReq(P,k,why){P.win('req',k);P.count(k==='fail'?'falha':'okN');P.log('req',{k,why})}
function requisicao(P){const c=P.cfg;
 P.send('cli','bld','ok',()=>{
  if(!c.builder&&P.rand()<.15){P.flash('bld','alert');P.send('bld','fac','fail',()=>fimReq(P,'fail','proposta sem campo obrigatório (construtor telescópico)'));return}
  P.path(['bld','fac','tpl'],'ok',()=>{
   const pulou=!c.template&&P.s.copiasDiv>0&&P.rand()<.35;
   P.send('tpl','deco','ok',()=>{const cai=P.rand()<c.falhaApi/100;
    P.path(['deco','adp','ext'],cai?'fail':'ok',()=>{
     const seguir=()=>P.path(['ext','adp','deco','tpl'],'ok',()=>P.send('tpl','strat','ok',()=>P.send('strat','pub','ok',()=>{
      if(pulou){P.flash('tpl','alert');fimReq(P,'fail','cópia do fluxo sem a correção de auditoria');return}
      if(c.smsFora&&!c.observer){P.flash('pub','alert');fimReq(P,'fail','SMS fora derrubou a contratação (chamada direta)');return}
      P.send('pub','obs',c.smsFora?'mid':'ok',()=>{if(c.smsFora)P.count('isolada');fimReq(P,'ok','contratado')})})));
     if(!cai){seguir();return}
     if(c.decorator&&P.rand()<.9){P.count('retry');P.send('deco','adp','mid',()=>P.send('adp','ext','ok',seguir),{ring:true});return}
     P.send('ext','adp','fail',()=>fimReq(P,'fail','API caiu e não havia retry'))})})})})}
function regM(P,tipo,arqs,k,why){const s=P.s;s.n++;s.arqs+=arqs;(s.h[tipo]=s.h[tipo]||[]).push({arqs,k});if(s.h[tipo].length>10)s.h[tipo].shift();P.win('mud',k);if(k==='fail')P.count('regr');P.count('mudN');P.log('mudanca',{tipo,arqs,k,why})}
function mudanca(P){const c=P.cfg,s=P.s;const tipo=c.foco?TIPOS[c.foco-1]:TIPOS[Math.floor(P.rand()*4)];
 if(tipo==='produto'){const arqs=1+(c.factory?0:3)+(c.strategy?0:1),r=(!c.factory&&P.rand()<.2)||(!c.strategy&&P.rand()<.25);
  P.path(['cli','bld','fac'],r?'fail':(arqs>1?'mid':'ok'),()=>P.send('tpl','strat',r?'fail':'ok',()=>regM(P,tipo,arqs,r?'fail':arqs>1?'mid':'ok',r?(c.factory?'switch editado quebrou produto antigo':'esqueceu um new espalhado'):'')));return}
 if(tipo==='correcao'){if(c.template){P.flash('tpl','on');regM(P,tipo,1,'ok','corrigido no método-modelo');return}
  const esq=P.rand()<.35;if(esq)s.copiasDiv++;P.flash('tpl',esq?'alert':'mid');regM(P,tipo,3,esq?'fail':'mid',esq?'uma das 3 cópias ficou sem a correção':'3 cópias editadas');return}
 if(tipo==='api'){if(c.adapter){P.flash('adp','on');regM(P,tipo,1,'ok','só o Adapter muda');return}
  const r=P.rand()<.25;P.send('ext','adp',r?'fail':'mid',()=>regM(P,tipo,5,r?'fail':'mid',r?'DTO legado vazado quebrou o domínio':'DTO legado espalhado'));return}
 if(c.observer){P.send('pub','obs','ok',()=>{s.inscritos++;regM(P,tipo,1,'ok','novo listener, publicador intocado')});return}
 const r=P.rand()<.2;P.flash('tpl',r?'alert':'mid');s.inscritos++;regM(P,tipo,2,r?'fail':'mid',r?'editar o fluxo para chamar o CRM quebrou a contratação':'fluxo editado')}

const palco={
 nodes:[
  {id:'cli',label:'Requisição',x:.1,y:.16},{id:'bld',label:'Builder',x:.36,y:.16},{id:'fac',label:'Factory',x:.62,y:.16},{id:'tpl',label:'Template',x:.88,y:.16},
  {id:'ext',label:'API legada',x:.1,y:.5},{id:'adp',label:'Adapter',x:.36,y:.5},{id:'deco',label:'Decorator',x:.62,y:.5},{id:'strat',label:'Strategy',x:.88,y:.5},
  {id:'obs',label:'Observers',x:.62,y:.84},{id:'pub',label:'Evento',x:.88,y:.84}],
 edges:[{from:'cli',to:'bld'},{from:'bld',to:'fac'},{from:'fac',to:'tpl'},{from:'tpl',to:'deco'},{from:'deco',to:'adp'},{from:'adp',to:'ext'},
  {from:'tpl',to:'strat'},{from:'strat',to:'pub'},{from:'pub',to:'obs'}],
 defaults:{req:6,mudancas:3,foco:0,falhaApi:0,smsFora:false,builder:true,factory:true,strategy:true,template:true,adapter:true,decorator:true,observer:true},
 controls:[
  {type:'range',key:'req',label:'Propostas/min',min:0,max:12},
  {type:'range',key:'mudancas',label:'Mudanças/min',min:0,max:12},
  {type:'range',key:'foco',label:'Tipo de mudança',min:0,max:4,fmt:v=>FOCO[v]},
  {type:'range',key:'falhaApi',label:'Falhas da API legada',min:0,max:60,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'smsFora',label:'Serviço de SMS',onTxt:'fora',offTxt:'ok'},
  {type:'toggle',key:'builder',label:'Builder'},{type:'toggle',key:'factory',label:'Factory'},{type:'toggle',key:'strategy',label:'Strategy'},
  {type:'toggle',key:'template',label:'Template Method'},{type:'toggle',key:'adapter',label:'Adapter'},{type:'toggle',key:'decorator',label:'Decorator (retry+log)'},{type:'toggle',key:'observer',label:'Observer (eventos)'}],
 presets:[
  {label:'Padrões no lugar',cfg:{}},
  {label:'Código ingênuo',cfg:{builder:false,factory:false,strategy:false,template:false,adapter:false,decorator:false,observer:false}},
  {label:'Derrubar a API legada',cfg:{falhaApi:40}},
  {label:'Derrubar o SMS',cfg:{smsFora:true}},
  {label:'Sem Decorator, API instável',cfg:{decorator:false,falhaApi:30}},
  {label:'Sem Template, correções',cfg:{template:false,foco:2,mudancas:8}}],
 counters:[
  {key:'okN',label:'Contratadas'},
  {key:'falha',label:'Falhas em runtime',tone:'fail'},
  {key:'retry',label:'Retries (Decorator)',tone:'mid'},
  {key:'mC',label:'Mudanças',get:P=>P.s.n?P.s.n+' · '+(P.s.arqs/P.s.n).toFixed(1).replace('.',',')+' arq/mudança':'—',dep:['mudN']},
  {key:'regr',label:'Regressões',tone:'fail'}],
 windows:[{key:'req',label:'Últimas propostas',size:10},{key:'mud',label:'Últimas mudanças',size:8}],
 legend:[['ok','ok, mudança localizada'],['mid','retry, falha isolada, várias edições'],['fail','falha em runtime ou regressão']],
 configNome:'decisões de design (simulação)',
 init(P){return {n:0,arqs:0,h:{},copiasDiv:0,inscritos:2}},
 tick(P){const c=P.cfg;if(c.req>0)P.every('r',12/c.req,()=>requisicao(P));if(c.mudancas>0)P.every('m',12/c.mudancas,()=>mudanca(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cli',{st:c.req>0?'on':'off',sub:c.req+'/min'});
  P.node('bld',{st:c.builder?'on':'alert',sub:c.builder?'imutável':'new P(a,b,…11)'});
  P.node('fac',{st:c.factory?'on':'mid',sub:c.factory?'um lugar cria':'new espalhado'});
  P.node('tpl',{st:c.template?'on':s.copiasDiv?'alert':'mid',sub:c.template?'esqueleto fixo':'3 cópias'});
  P.node('strat',{st:c.strategy?'on':'mid',sub:c.strategy?'1 por produto':'switch'});
  P.node('deco',{st:c.decorator?'on':'off',sub:c.decorator?'retry+log':'sem camada'});
  P.node('adp',{st:c.adapter?'on':'mid',sub:c.adapter?'traduz XML':'DTO vaza'});
  P.node('ext',{st:c.falhaApi?'alert':'idle',sub:c.falhaApi?c.falhaApi+'% falha':'SOAP'});
  P.node('pub',{st:c.observer?'on':'mid',sub:c.observer?'publica evento':'chama direto'});
  P.node('obs',{st:c.smsFora?'mid':'on',sub:s.inscritos+' inscritos'})},
 configText(c){return [
  '// como o fluxo de contratação foi escrito (simulação didática)',
  'criação: '+(c.builder?'Proposta.builder()…build()  // valida no build':'new Proposta(cpf, null, 84, null, …)  // 11 parâmetros'),
  'instanciação: '+(c.factory?'RegraProdutoFactory.para(tipo)':'new RegraInss() espalhado em 4 classes'),
  'cálculo: '+(c.strategy?'Map<TipoProduto, RegraParcela>':'switch (tipo) { … }'),
  'fluxo: '+(c.template?'abstract FluxoContratacao.executar() { validar(); calcular(); averbar(); auditar(); }':'FluxoInss, FluxoPublico, FluxoPrivado copiados'),
  'integração: '+(c.adapter?'MargemLegadaAdapter implements MargemPort':'ConsultaMargemSoapResponse usado no domínio'),
  'resiliência: '+(c.decorator?'new Retry(new Log(adapter))':'nenhuma'),
  'pós-contratação: '+(c.observer?'publisher.publishEvent(new PropostaContratada(…))':'sms.enviar(); auditoria.gravar(); crm.atualizar();'),
  '// ambiente (simulação)',
  'propostas_por_min: '+c.req,
  'mudancas_por_min: '+c.mudancas+'   # '+FOCO[c.foco],
  'api_legada_falhas: '+c.falhaApi+'%',
  'sms: '+(c.smsFora?'FORA':'ok')].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`<b>${P.c.okN||0}</b> proposta(s) contratada(s), <b>${P.c.falha||0}</b> falha(s) em runtime.`);
  if(P.c.retry)t.push(`O Decorator fez <b>${P.c.retry}</b> retry(s) sem que o Adapter soubesse.`);
  if(P.c.isolada)t.push(`SMS fora: <b>${P.c.isolada}</b> contratação(ões) seguiram; só o listener de SMS falhou.`);
  if(s.n)t.push(`Mudanças: média de <b>${(s.arqs/s.n).toFixed(1).replace('.',',')}</b> arquivo(s), <b>${P.c.regr||0}</b> regressão(ões).`);
  if(s.copiasDiv)t.push(`${s.copiasDiv} cópia(s) do fluxo ficaram sem uma correção: o bug aparece só no produto daquela cópia.`);
  return t.join(' ')}
};

/* ---------- código ---------- */
const C={
builder:`// Builder: objeto imutável com muitos campos, validado num ponto
public final class Proposta {
  private final Cpf cpf; private final Dinheiro valor; private final int prazo; private final Convenio convenio;
  private Proposta(Builder b) { cpf = b.cpf; valor = b.valor; prazo = b.prazo; convenio = b.convenio; }
  public static Builder builder() { return new Builder(); }
  public static final class Builder {
    private Cpf cpf; private Dinheiro valor; private int prazo; private Convenio convenio;
    public Builder cpf(Cpf c) { this.cpf = c; return this; }
    public Builder valor(Dinheiro v) { this.valor = v; return this; }
    public Builder prazo(int p) { this.prazo = p; return this; }
    public Builder convenio(Convenio c) { this.convenio = c; return this; }
+   public Proposta build() {
+     requireNonNull(cpf, "cpf"); requireNonNull(valor, "valor");
+     if (prazo <= 0) throw new IllegalArgumentException("prazo");
+     return new Proposta(this);
+   }
  }
}
// Proposta p = Proposta.builder().cpf(cpf).valor(v).prazo(84).convenio(inss).build();
// Não use: 3 campos → record Proposta(Cpf cpf, Dinheiro valor, int prazo) basta.`,
factory:`// Factory: um lugar sabe criar a implementação certa
@Component
class RegraProdutoFactory {
  private final Map<TipoProduto, RegraProduto> regras;
  RegraProdutoFactory(List<RegraProduto> todas) {          // Spring injeta todas
    this.regras = todas.stream().collect(toMap(RegraProduto::tipo, identity()));
  }
+ RegraProduto para(TipoProduto t) {
+   return Optional.ofNullable(regras.get(t)).orElseThrow(() -> new ProdutoNaoSuportado(t));
+ }
}
// Não use: um tipo só, criado num lugar só → new direto.`,
strategy:`// Strategy: algoritmo intercambiável por produto
interface RegraProduto {
  TipoProduto tipo();
  Dinheiro parcelaMaxima(Margem m, Proposta p);
}
@Component class RegraInss implements RegraProduto { ... }
@Component class RegraPrivado implements RegraProduto { ... }
+ @Component class RegraCartaoBeneficio implements RegraProduto { ... }  // produto novo = classe nova
// Em Java moderno, estratégias pequenas podem ser lambdas: Function<Proposta, Dinheiro>.
// Não use: dois ramos estáveis que nunca vão crescer → if.`,
template:`// Template Method: esqueleto fixo, passos variáveis
public abstract class FluxoContratacao {
+ public final Resultado executar(Proposta p) {   // final: ninguém pula etapa
+   validar(p);
+   Dinheiro parcela = calcular(p);
+   averbar(p, parcela);
+   auditar(p);                                   // correção comum: um lugar
+   return Resultado.ok(parcela);
+ }
  protected abstract void validar(Proposta p);
  protected abstract Dinheiro calcular(Proposta p);
  protected void averbar(Proposta p, Dinheiro x) { ... }   // gancho com padrão
  private void auditar(Proposta p) { ... }
}
// Alternativa por composição: um fluxo recebendo List<Etapa> (mais flexível, menos rígido).
// Não use: herança profunda de fluxos; prefira composição quando os passos variam muito.`,
adapter:`// Adapter: interface que o domínio quer × API que existe
class MargemLegadaAdapter implements MargemPort {           // o que o domínio quer
  private final ConsultaMargemSoapClient soap;              // o que existe (legado)
+ public SituacaoMargem consultar(Cpf cpf) {
+   ConsultaMargemSoapResponse r = soap.consultar(new ConsultaMargemSoapRequest(cpf.valor()));
+   return new SituacaoMargem(Dinheiro.de(r.getVlBeneficio()), Dinheiro.de(r.getVlComprometido()));
+ }
}
// Quando a API legada muda, só este arquivo muda.`,
decorator:`// Decorator: mesma interface, comportamento a mais, empilhável
class RetryMargem implements MargemPort {
  private final MargemPort alvo; private final int tentativas;
+ public SituacaoMargem consultar(Cpf cpf) {
+   for (int i = 1; ; i++) {
+     try { return alvo.consultar(cpf); }
+     catch (MargemIndisponivel e) { if (i >= tentativas) throw e; espera(i); }
+   }
+ }
}
class LogMargem implements MargemPort { ... }               // loga tempo e resultado
// Montagem: MargemPort m = new RetryMargem(new LogMargem(new MargemLegadaAdapter(soap)), 3);
// No Spring, o mesmo papel costuma ser feito por proxies/AOP (@Retryable, Resilience4j).
// Não use: retry em operação não idempotente sem chave de idempotência.`,
observer:`// Observer: quem contrata não conhece quem reage
record PropostaContratada(UUID id, Cpf cpf, Dinheiro parcela) {}

class ContratarService {
  private final ApplicationEventPublisher eventos;
  Resultado contratar(Proposta p) {
    ...
+   eventos.publishEvent(new PropostaContratada(id, p.cpf(), parcela));
    return r;
  }
}
@Component class AvisoSms {
  @TransactionalEventListener(phase = AFTER_COMMIT)   // só depois do commit
  void on(PropostaContratada e) { ... }               // falhou? não desfaz o contrato
}
// Entre serviços, o mesmo papel vira mensageria (Kafka/RabbitMQ) + outbox.
// Não use: quando a ordem e a falha importam para o resultado (ex.: averbação) → chamada direta.`};

const PAT=[
 ['Builder','Criação','Objeto com muitos campos, opcionais e invariantes; imutável.','3–4 campos (use record); objeto mutável de configuração simples.','Lombok @Builder; StringBuilder; HttpRequest.newBuilder()'],
 ['Factory (Method / simples)','Criação','Escolher a implementação em um lugar; esconder new de quem usa.','Um tipo só; criação trivial.','List.of(), Spring BeanFactory, Executors.newFixedThreadPool'],
 ['Strategy','Comportamento','Algoritmo que varia por tipo/configuração e cresce.','Dois ramos estáveis; variação especulativa.','Comparator, injeção de List<Interface> no Spring'],
 ['Template Method','Comportamento','Esqueleto fixo com passos variáveis; garantir ordem e etapas obrigatórias.','Passos muito variáveis (prefira composição); herança profunda.','JdbcTemplate (callbacks), AbstractList, OncePerRequestFilter'],
 ['Adapter','Estrutural','Integrar API existente com interface que você quer.','Quando você controla os dois lados e pode só ajustar a interface.','InputStreamReader, adaptadores da arquitetura hexagonal'],
 ['Decorator','Estrutural','Somar comportamento (retry, log, cache, métrica) sem mudar a classe.','Pilha longa difícil de depurar; quando AOP do framework já resolve.','BufferedInputStream, Collections.unmodifiableList'],
 ['Observer','Comportamento','Vários interessados reagindo a um evento, sem o publicador conhecê-los.','Quando o resultado depende da reação (precisa de chamada direta e transação).','ApplicationEventPublisher, listeners de UI, Kafka entre serviços']];

window.TEMA={
id:'design-patterns',titulo:'Design patterns no dia a dia Java',curto:'Design patterns',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring). Fluxo de contratação de consignado hipotético; API legada e números do palco são fictícios.',
palco,
inicio:{titulo:'Sete padrões que você já usa (e quando não usar)',
 lead:'Design patterns são soluções nomeadas para problemas recorrentes de design, catalogadas pelo “Gang of Four” (Gamma, Helm, Johnson, Vlissides, 1994). O valor está no vocabulário comum e no problema que cada um resolve, não em aplicar o máximo possível.',
 pontos:[['Criação','<b>Builder</b> (objeto complexo e imutável) e <b>Factory</b> (um lugar escolhe e cria a implementação).'],
  ['Comportamento','<b>Strategy</b> (algoritmo intercambiável), <b>Template Method</b> (esqueleto fixo, passos variáveis) e <b>Observer</b> (reagir a eventos sem acoplar).'],
  ['Estrutura','<b>Adapter</b> (traduz uma interface para outra) e <b>Decorator</b> (soma comportamento empilhando a mesma interface).'],
  ['Quando NÃO usar','Sem variação real, o padrão é só indireção. Espere o segundo caso; em Java moderno, record, lambda e sealed resolvem muita coisa sem cerimônia.']]},
labIntro:'Propostas atravessam o fluxo (Builder → Factory → Template → Decorator/Adapter → Strategy → Evento). Mudanças chegam por cima. Desligue um padrão para ver a versão ingênua; use “Tipo de mudança” para focar.',

context:[
 {titulo:'Código ingênuo',cfg:{builder:false,factory:false,strategy:false,template:false,adapter:false,decorator:false,observer:false,falhaApi:15,mudancas:6},
  texto:'Construtor com 11 parâmetros, switch por produto, três fluxos copiados, DTO SOAP no domínio, chamada direta a SMS e CRM. Funciona no caminho feliz.',olhe:'as duas janelas misturando violeta e vermelho.',foco:['bld','tpl']},
 {titulo:'Builder e Factory',cfg:{builder:true,factory:true,strategy:false,template:false,adapter:false,decorator:false,observer:false,falhaApi:0,mudancas:6,foco:1},
  texto:'Proposta passa a nascer válida (build() confere invariantes) e um único lugar cria a regra de cada produto.',olhe:'o Builder parando de soltar tokens vermelhos.',foco:['bld','fac']},
 {titulo:'Strategy e Template Method',cfg:{builder:true,factory:true,strategy:true,template:true,adapter:false,decorator:false,observer:false,mudancas:8,foco:2},
  texto:'O cálculo vira uma Strategy por produto; o fluxo vira um esqueleto final com passos variáveis. Correção de auditoria é feita uma vez.',olhe:'mudanças de “correção comum” tocando 1 arquivo.',foco:['tpl','strat']},
 {titulo:'A API legada instável',cfg:{adapter:true,decorator:false,observer:false,falhaApi:35,mudancas:0},
  texto:'O Adapter isolou o SOAP, mas a API falha 35% das vezes e não existe retry.',olhe:'tokens vermelhos voltando da API legada.',foco:['adp','ext']},
 {titulo:'Decorator: retry e log sem tocar o Adapter',cfg:{adapter:true,decorator:true,observer:false,falhaApi:35,mudancas:0},
  texto:'RetryMargem envolve LogMargem, que envolve o Adapter. Mesma interface, comportamento empilhado.',olhe:'tokens violetas com anel (retry) e o contador de retries.',foco:['deco']},
 {titulo:'Observer: o SMS cai e ninguém percebe',cfg:{decorator:true,observer:true,smsFora:true,falhaApi:10,mudancas:2,foco:4},
  texto:'A contratação publica PropostaContratada. Listeners reagem depois do commit; SMS fora não desfaz contrato.',olhe:'tokens violetas no Observers e propostas azuis.',foco:['pub','obs']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é um pattern','<p>Uma descrição de <b>problema recorrente + solução + consequências</b>, com nome. O catálogo GoF tem 23 padrões (criação, estrutura, comportamento); no dia a dia Java/Spring, meia dúzia aparece toda semana, muitas vezes já embutida no framework.</p>'],
  ['Por que estudar','<p>Vocabulário (“põe um Decorator de retry”) e reconhecimento: você passa a ver Strategy no <code>Comparator</code>, Template no <code>JdbcTemplate</code>, Observer no <code>ApplicationEventPublisher</code>, Decorator no <code>BufferedInputStream</code>.</p>'],
  ['Java moderno muda a forma','<ul><li><b>record</b> substitui Builder em objetos pequenos.</li><li><b>lambda</b> é Strategy de uma linha.</li><li><b>sealed + switch com pattern matching</b> (Java 21) torna o switch exaustivo: às vezes é melhor que Strategy quando o conjunto de tipos é fechado.</li></ul>'],
  ['Trilha de 30 min por dia (6 dias)','<ol><li>Contexto.</li><li>Passos: criação.</li><li>Passos: comportamento.</li><li>Passos: estrutura.</li><li>Lab + cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'tabela',titulo:'Os sete: quando usar, quando NÃO usar',head:['Padrão','Família','Use quando','Não use quando','Você já usa em'],rows:PAT},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Strategy × Template Method','Strategy: composição, troca o algoritmo inteiro. Template: herança, troca passos de um esqueleto fixo.'],
  ['Adapter × Decorator','Adapter muda a interface (traduz). Decorator mantém a interface e acrescenta comportamento.'],
  ['Factory × Builder','Factory escolhe <b>qual</b> objeto criar. Builder monta <b>um</b> objeto complexo passo a passo.'],
  ['Observer × mensageria','Observer é dentro do processo. Entre serviços, vira tópico/fila, com entrega e ordem garantidas por outra infraestrutura.'],
  ['Strategy × switch exaustivo','Tipos fechados e estáveis: sealed + switch é mais simples. Tipos abertos e crescentes: Strategy.']]}],

passosCfg:{req:4,mudancas:2},
passos:[
 {titulo:'Criação: Builder e Factory',passos:[
  {t:'Builder',d:'A Proposta nasce válida ou não nasce. Sem setters: imutável.',code:C.builder,hl:'auto',foco:['cli','bld'],caminho:['cli','bld'],gate:'build() confere invariantes'},
  {t:'Factory',d:'Quem usa pede pelo tipo; a factory sabe qual classe criar. Com Spring, a lista de implementações é injetada.',code:C.factory,hl:'auto',foco:['fac'],caminho:['bld','fac']}]},
 {titulo:'Comportamento: Strategy, Template, Observer',passos:[
  {t:'Template Method',d:'O esqueleto é <code>final</code>: nenhuma subclasse pula a auditoria.',code:C.template,hl:'auto',foco:['tpl'],caminho:['fac','tpl']},
  {t:'Strategy',d:'O cálculo por produto é intercambiável; produto novo é classe nova.',code:C.strategy,hl:'auto',foco:['strat'],caminho:['tpl','strat']},
  {t:'Observer',d:'Publica o fato; quem se interessa reage. Falha de um listener não desfaz o contrato.',code:C.observer,hl:'auto',foco:['pub','obs'],caminho:['strat','pub','obs']}]},
 {titulo:'Estrutura: Adapter e Decorator',passos:[
  {t:'Adapter',d:'Traduz a API SOAP legada para a interface que o domínio quer.',code:C.adapter,hl:'auto',foco:['adp','ext'],caminho:['adp','ext']},
  {t:'Decorator',d:'Retry e log empilhados sobre o Adapter, sem mudá-lo.',code:C.decorator,hl:'auto',foco:['deco','adp'],caminho:['tpl','deco','adp','ext'],tipo:'mid'}]}],

cenarios:[
 Q('Sem Builder, a proposta é criada com new e 11 parâmetros. O que acontece em runtime?',['Nada','Algumas propostas nascem sem campo obrigatório e falham mais adiante','Erro de compilação','Fica mais rápido'],1,
  'Construtor telescópico com null e ordem de parâmetros trocada passa no compilador. O build() centraliza a validação.',
  {titulo:'Sem Builder',situacao:'Construtor de 11 parâmetros.',skill:'builder',setup:{builder:false,req:10,mudancas:0},rotulo:'sem Builder',
   ate:P=>(P.c.falha||0)>=2,tempo:14,resultado:P=>`${P.c.falha||0} proposta(s) inválidas em ${(P.c.okN||0)+(P.c.falha||0)}.`,
   erros:['Builder sem validação no build(): só troca a sintaxe.','Builder para record de 3 campos: cerimônia.']}),
 Q('Sem Factory e sem Strategy, chega um produto novo. Quantos arquivos mudam?',['1','~4, e às vezes um new esquecido quebra','0','Só o teste'],1,
  'Criação espalhada + switch: o produto novo exige caçar todos os pontos.',
  {titulo:'Produto novo, código ingênuo',situacao:'Factory e Strategy desligados.',skill:'criacao',setup:{factory:false,strategy:false,foco:1,mudancas:10,req:0},rotulo:'produto novo',
   ate:P=>P.s.n>=4,tempo:12,resultado:P=>`${(P.s.arqs/Math.max(1,P.s.n)).toFixed(1)} arq/mudança, ${P.c.regr||0} regressão(ões).`,
   erros:['Factory que é só um switch gigante: move o problema de lugar.','Strategy para 2 casos estáveis.']}),
 Q('Três fluxos copiados e chega uma correção comum (auditoria). O que pode acontecer?',['Nada','Uma cópia fica sem a correção e o bug aparece só naquele produto','Todas as cópias se atualizam','Erro de compilação'],1,
  'Cópia é dívida: cada correção precisa ser lembrada N vezes. O Template põe o esqueleto em um lugar.',
  {titulo:'Fluxos copiados',situacao:'Template desligado, correções chegando, propostas rodando.',skill:'template',setup:{template:false,foco:2,mudancas:10,req:8},rotulo:'cópias',
   ate:P=>(P.c.regr||0)>=1,tempo:12,resultado:P=>`${P.s.copiasDiv} cópia(s) divergente(s); ${P.c.falha||0} proposta(s) sem auditoria.`,
   erros:['Herança de 4 níveis de fluxos: Template vira armadilha.','Template sem final em executar(): subclasse sobrescreve e pula etapa.']}),
 Q('API legada falhando 30% e sem Decorator. E as propostas?',['Todas ok','~30% falham','Fazem retry sozinhas','Ficam lentas'],1,
  'Sem camada de resiliência, falha transitória vira falha de negócio.',
  {titulo:'Sem Decorator',situacao:'API instável, sem retry.',skill:'integracao',setup:{decorator:false,falhaApi:30,req:10,mudancas:0},rotulo:'sem retry',
   ate:P=>(P.c.falha||0)>=2,tempo:18,resultado:P=>`${P.c.falha||0} falha(s) em ${(P.c.okN||0)+(P.c.falha||0)} proposta(s).`,
   erros:['Retry dentro do Adapter: mistura tradução com resiliência.','Retry em operação não idempotente (averbação) sem chave de idempotência.']}),
 Q('Sem Adapter, a API legada muda um campo. Quantos arquivos mudam?',['1','~5: o DTO SOAP estava espalhado','0','2'],1,
  'O Adapter confina o formato externo; sem ele, o legado vaza para o domínio.',
  {titulo:'Sem Adapter',situacao:'Mudanças na API legada.',skill:'integracao',setup:{adapter:false,foco:3,mudancas:10,req:0},rotulo:'DTO vazado',
   ate:P=>P.s.n>=3,tempo:10,resultado:P=>`${(P.s.arqs/Math.max(1,P.s.n)).toFixed(1)} arq/mudança.`,
   erros:['Adapter que devolve o próprio DTO legado: não traduz nada.']}),
 Q('SMS fora e o fluxo chama SMS direto. O que acontece com a contratação?',['Segue','Falha: a contratação depende do SMS','Faz retry','Vira assíncrona'],1,
  'Chamada direta acopla resultado a efeito colateral. Com evento após o commit, só o listener falha.',
  {titulo:'SMS fora',situacao:'Observer desligado, SMS caído.',skill:'observer',setup:{observer:false,smsFora:true,req:10,mudancas:0},rotulo:'SMS fora',
   ate:P=>(P.c.falha||0)>=3,tempo:10,resultado:P=>`${P.c.falha||0} contratação(ões) derrubadas pelo SMS.`,
   erros:['Listener síncrono dentro da transação: falha do SMS ainda faz rollback.','Usar evento para algo cujo resultado importa (averbação).']})],

skills:[
 {id:'builder',nome:'Builder',curto:'Builder',
  main:Q('Sem Builder, o que o nó Builder mostra?',['Nada','Tokens vermelhos: propostas inválidas','Retries'],1,'Validação espalhada falha.',
   {setup:{builder:false,req:10,mudancas:0},rotulo:'sem Builder',ate:P=>(P.c.falha||0)>=1,tempo:12,resultado:P=>`${P.c.falha||0} inválida(s).`}),
  nar:Q('Onde o Builder deve validar invariantes?',['Em cada setter','No build()','No chamador'],1,'Um ponto, antes de existir o objeto.'),
  devil:Q('Toda classe de dados deveria ter Builder?',['Sim','Não: com 3–4 campos obrigatórios, um record é mais simples e seguro','Só com Lombok'],1,'Builder paga com muitos campos e opcionais.'),
  explica:'<b>Builder</b>: monta um objeto complexo passo a passo e entrega pronto e <b>imutável</b>; <code>build()</code> valida invariantes. Use com muitos campos/opcionais; com poucos, <code>record</code>.',
  reteste:Q('new Proposta(cpf, null, 84, null, null, true, …) é problema porque…',['É feio','Ordem e nulls passam no compilador e viram bug em runtime','É lento'],1,'Erro silencioso.'),
  tarefa:{texto:'Faça as <b>últimas 10 propostas</b> saírem sem falha.',setup:{builder:false,req:10,mudancas:0,falhaApi:0,smsFora:false},restricao:c=>c.req>=6,
   check:P=>{const w=last(P.w.req,10);return w.length===10&&!w.includes('fail')},dica:'O objeto deveria nascer válido ou não nascer.',ok:'Proposta inválida não existe.'}},
 {id:'criacao',nome:'Factory + Strategy',curto:'Factory/Strategy',
  main:Q('Produto novo com new espalhado e switch. O que sobe?',['Nada','Arquivos por mudança e regressões','Retries'],1,'Criação e algoritmo espalhados.',
   {setup:{factory:false,strategy:false,foco:1,mudancas:10,req:0},rotulo:'ingênuo',ate:P=>P.s.n>=3,tempo:10,resultado:P=>`${(P.s.arqs/Math.max(1,P.s.n)).toFixed(1)} arq/mudança.`}),
  nar:Q('Factory decide…',['Como montar um objeto passo a passo','Qual implementação criar','A ordem dos passos'],1,'Builder monta; Factory escolhe.'),
  devil:Q('Com Java 21, sealed + switch exaustivo não substitui Strategy?',['Sempre','Quando o conjunto de tipos é fechado e estável, sim; quando cresce e cada tipo tem muito comportamento, Strategy','Nunca'],1,'Depende de quão aberto é o conjunto.'),
  explica:'<b>Factory</b> concentra a decisão de criação (com Spring: mapa montado da <code>List</code> injetada). <b>Strategy</b> põe o algoritmo de cada produto numa classe. Juntos: produto novo = uma classe nova.',
  reteste:Q('Uma Factory com switch de 300 linhas resolveu o problema?',['Sim','Moveu o switch de lugar; o ganho vem de cada produto ser uma classe','Sim, se tiver teste'],1,'Strategy dentro da Factory.'),
  tarefa:{texto:'Só produtos novos chegando. Faça os <b>últimos 4</b> tocarem <b>um arquivo</b> sem regressão.',setup:{factory:false,strategy:false,foco:1,mudancas:10,req:0},restricao:c=>c.foco===1,
   check:P=>{const h=last(P.s.h.produto,4);return h.length===4&&h.every(x=>x.arqs===1&&x.k==='ok')},dica:'Dois padrões trabalham juntos aqui.',ok:'Produto novo = classe nova.'}},
 {id:'template',nome:'Template Method',curto:'Template',
  main:Q('Fluxos copiados e uma correção comum. O que o palco mostra?',['Tudo azul','Cópias divergentes e propostas sem auditoria','Retries'],1,'Correção esquecida numa cópia.',
   {setup:{template:false,foco:2,mudancas:10,req:6},rotulo:'cópias',ate:P=>P.s.copiasDiv>=1,tempo:10,resultado:P=>`${P.s.copiasDiv} cópia(s) divergente(s).`}),
  nar:Q('Por que executar() é final?',['Performance','Para nenhuma subclasse pular ou reordenar etapas','Convenção'],1,'O esqueleto é a garantia.'),
  devil:Q('Template Method é herança. Não é sempre melhor composição?',['Sempre','Quando os passos variam muito, sim (List<Etapa>); para esqueleto estável com poucos ganchos, Template é direto','Nunca'],1,'Escolha pela variação.'),
  explica:'<b>Template Method</b>: método <code>final</code> define a ordem (validar → calcular → averbar → auditar); subclasses implementam só os passos variáveis. Correção comum: um lugar.',
  reteste:Q('JdbcTemplate é Template Method?',['Não','Sim, com callbacks no lugar de subclasses: abre conexão, executa o seu código, fecha','Só no nome'],1,'Variação por callback.'),
  tarefa:{texto:'Correções comuns chegando. Faça as <b>últimas 4</b> tocarem <b>um arquivo</b>.',setup:{template:false,foco:2,mudancas:10,req:0},restricao:c=>c.foco===2,
   check:P=>{const h=last(P.s.h.correcao,4);return h.length===4&&h.every(x=>x.arqs===1&&x.k==='ok')},dica:'O esqueleto deveria existir uma vez.',ok:'Uma correção, um lugar.'}},
 {id:'integracao',nome:'Adapter + Decorator',curto:'Adapter/Decorator',
  main:Q('API falhando 30% sem Decorator. O que acontece?',['Retry','Falhas chegando ao cliente','Nada'],1,'Sem camada de resiliência.',
   {setup:{decorator:false,falhaApi:30,req:10,mudancas:0},rotulo:'sem retry',ate:P=>(P.c.falha||0)>=2,tempo:18,resultado:P=>`${P.c.falha||0} falha(s).`}),
  nar:Q('Qual muda a interface?',['Decorator','Adapter','Os dois'],1,'Adapter traduz; Decorator mantém.'),
  devil:Q('Por que não pôr o retry dentro do Adapter?',['Tanto faz','Mistura tradução com resiliência; com Decorator, retry e log se empilham e se testam separados','É mais lento'],1,'Uma responsabilidade por camada.'),
  explica:'<b>Adapter</b> converte a API existente (SOAP legado) na interface do domínio. <b>Decorator</b> implementa a mesma interface e envolve outra instância, somando retry, log, cache ou métrica. No Spring, AOP/Resilience4j fazem esse papel por proxy.',
  reteste:Q('BufferedInputStream(new FileInputStream(f)) é…',['Adapter','Decorator','Factory'],1,'Mesma interface, buffer a mais.'),
  tarefa:{texto:'API legada falhando 30%. Faça as <b>últimas 10 propostas</b> saírem sem falha, <b>sem reduzir a falha da API</b>.',setup:{decorator:false,falhaApi:30,req:10,mudancas:0},restricao:c=>c.falhaApi>=30,
   check:P=>{const w=last(P.w.req,10);return w.length===10&&!w.includes('fail')},dica:'Uma camada com a mesma interface pode tentar de novo.',ok:'Falha transitória absorvida.'}},
 {id:'observer',nome:'Observer',curto:'Observer',
  main:Q('SMS fora com chamada direta. E a contratação?',['Segue','Falha','Retry'],1,'Resultado acoplado a efeito colateral.',
   {setup:{observer:false,smsFora:true,req:10,mudancas:0},rotulo:'SMS fora',ate:P=>(P.c.falha||0)>=2,tempo:10,resultado:P=>`${P.c.falha||0} falha(s).`}),
  nar:Q('Por que @TransactionalEventListener(AFTER_COMMIT)?',['Performance','Para reagir só se o contrato foi gravado, e sem derrubá-lo','Para ordenar'],1,'Evento após o fato.'),
  devil:Q('Então todo passo pós-contratação deve virar evento?',['Sim','Não: se o resultado depende do passo (averbação), chamada direta na mesma transação','Só com Kafka'],1,'Evento para efeito colateral, não para regra.'),
  explica:'<b>Observer</b>: o publicador anuncia um fato (<code>PropostaContratada</code>) e não conhece quem reage. Novo interessado = novo listener. Falha de um listener fica isolada. Entre serviços: mensageria + outbox.',
  reteste:Q('Chega o CRM querendo saber das contratações. Com Observer você…',['Edita o fluxo','Cria um listener','Muda o evento'],1,'Publicador intocado.'),
  tarefa:{texto:'SMS fora. Faça as <b>últimas 10 propostas</b> saírem sem falha, <b>com o SMS ainda fora</b>.',setup:{observer:false,smsFora:true,req:10,mudancas:0},restricao:c=>c.smsFora,
   check:P=>{const w=last(P.w.req,10);return w.length===10&&!w.includes('fail')},dica:'A contratação não deveria saber que o SMS existe.',ok:'Efeito colateral isolado.'}}],

diagnostico:[
 Q('Objeto com 11 campos, vários opcionais, imutável:',['Factory','Builder','Observer','Adapter','Não sei'],1,'',{skill:'builder'}),
 Q('Cálculo diferente por produto, com produtos novos chegando:',['Strategy','Decorator','Builder','Observer','Não sei'],0,'',{skill:'criacao'}),
 Q('Esqueleto fixo com passos que variam por subclasse:',['Template Method','Adapter','Factory','Strategy','Não sei'],0,'',{skill:'template'}),
 Q('Somar retry sem mudar a classe original, mesma interface:',['Adapter','Decorator','Template','Builder','Não sei'],1,'',{skill:'integracao'}),
 Q('Vários interessados reagindo a “proposta contratada”:',['Observer','Strategy','Builder','Factory','Não sei'],0,'',{skill:'observer'})],

final:{pergunta:Q('Código ingênuo, API instável e SMS fora. Com propostas falhando agora, o que você aplica <b>primeiro</b>?',['Strategy, porque produto novo vem aí','Decorator de retry e Observer, porque hoje são eles que derrubam contratações','Builder em tudo','Template'],1,'Primeiro o que causa falha em runtime; depois o que encarece mudança.',
  {setup:{builder:false,factory:false,strategy:false,template:false,adapter:false,decorator:false,observer:false,falhaApi:25,smsFora:true,mudancas:6},rotulo:'ingênuo',tempo:4}),
 tarefa:{texto:'Com API falhando 25%, SMS fora e mudanças mistas: <b>últimas 10 propostas sem falha</b> e <b>últimas 6 mudanças</b> localizadas (azuis).',
  setup:{builder:false,factory:false,strategy:false,template:false,adapter:false,decorator:false,observer:false,falhaApi:25,smsFora:true,req:10,mudancas:10,foco:0},restricao:c=>c.falhaApi>=25&&c.smsFora&&c.foco===0,
  check:P=>{const r=last(P.w.req,10),m=last(P.w.mud,6);return r.length===10&&!r.includes('fail')&&m.length===6&&m.every(x=>x==='ok')},
  dica:'Os sete ligados.',ok:'Cada padrão no problema que ele resolve.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários construídos para estudo; não são casos reais documentados.',itens:[
  ['Case 1 · Retry sem reescrever a integração','<p><b>Contexto.</b> Cliente SOAP de margem instável. <b>Problema.</b> 5% de falhas transitórias derrubam propostas. <b>Restrição.</b> Não mexer no adaptador testado. <b>Solução.</b> Decorator <code>RetryMargem</code> (3 tentativas, backoff) + <code>LogMargem</code>; montagem na configuração. <b>Alternativa.</b> Resilience4j por anotação (mesmo papel via proxy). <b>Aprendizado.</b> Comportamento transversal empilha bem como Decorator.</p>'],
  ['Case 2 · Quatro produtos, três fluxos copiados','<p><b>Contexto.</b> INSS, servidor público e privado com fluxos copiados; chega cartão benefício. <b>Problema.</b> Correção de auditoria aplicada em 2 de 3 cópias. <b>Solução.</b> Template Method com <code>executar()</code> final + Strategy por produto para cálculo + Factory que escolhe a regra. <b>Decisão.</b> Template só para o esqueleto; variação grande vai para Strategy (composição). <b>Aprendizado.</b> Padrões combinam; cada um no problema que resolve.</p>'],
  ['Case 3 · Quando NÃO usar','<p><b>Contexto.</b> Um dev aplica Builder, Factory e Strategy num cadastro de feriados com 2 campos e 1 tipo. <b>Problema.</b> 9 arquivos para algo de 30 linhas; onboarding lento. <b>Solução.</b> Voltar para <code>record Feriado(LocalDate data, String nome)</code> e um service. <b>Aprendizado.</b> Padrão sem variação real é custo. Regra prática: espere o segundo caso concreto.</p>']]}]},
 {tipo:'grupo',titulo:'Antipadrões e excessos',blocos:[{tipo:'acordeao',itens:[
  ['Patternite','Aplicar padrão para mostrar que conhece. Sinal: interfaces com uma implementação e nomes como AbstractFactoryProviderImpl.'],
  ['Singleton manual','Em Spring, beans já são singletons por padrão; o Singleton clássico (estado global) dificulta teste.'],
  ['Observer para regra','Usar evento para algo cujo resultado importa: falha some do caminho principal.'],
  ['Decorator infinito','Pilha de 7 decorators: difícil de depurar; considere AOP ou consolidar.'],
  ['Template profundo','Herança de vários níveis: mudar a base quebra netos.']]}]},
 {tipo:'grupo',titulo:'Classifique',blocos:[{tipo:'classificar',intro:'Qual padrão? Toque para ver.',itens:[
  ['Comparator passado para List.sort','Strategy','Algoritmo de comparação intercambiável.'],
  ['Collections.unmodifiableList(lista)','Decorator','Mesma interface, restrição a mais.'],
  ['InputStreamReader(InputStream)','Adapter','Bytes → caracteres: muda a interface.'],
  ['HttpRequest.newBuilder().uri(u).GET().build()','Builder','Montagem passo a passo, objeto imutável.'],
  ['ApplicationEventPublisher.publishEvent','Observer','Publicador não conhece listeners.'],
  ['OncePerRequestFilter.doFilterInternal','Template Method','Esqueleto fixo, passo variável.']]}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentos','Polimorfismo · Composição × herança · Interfaces · Imutabilidade'],
  ['Os sete','Builder · Factory · Strategy · Template Method · Adapter · Decorator · Observer'],
  ['Relações','Strategy e Template realizam o O do SOLID · Adapter = adaptador hexagonal · Decorator ≈ AOP · Observer → mensageria/outbox'],
  ['Próximos','Command · Chain of Responsibility (filtros) · State · Proxy · padrões de resiliência (circuit breaker)']]},
 {tipo:'lista',titulo:'Referências',itens:['Gamma, Helm, Johnson, Vlissides, <i>Design Patterns</i> (1994)','Joshua Bloch, <i>Effective Java</i> (3ª ed., 2018), item 2: Builder','Eric Freeman & Elisabeth Robson, <i>Head First Design Patterns</i> (2ª ed., 2020)','Documentação Spring: ApplicationEventPublisher e @TransactionalEventListener']}]
};
})();
