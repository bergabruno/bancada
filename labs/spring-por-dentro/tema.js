/* Tema: Spring por dentro — IoC/DI, ciclo de vida, proxies, AOP e @Transactional. Só conteúdo; o motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});
/* ---------- simulação ----------
 Cada chamada: Controller → proxy → TransactionInterceptor → PedidoService.criar() (grava pedido)
 → registrarAuditoria() (REQUIRES_NEW) → pode lançar exceção → commit ou rollback. */
const bootFalha=c=>c.jdk&&c.injClasse;
const intercepta=c=>c.gerenciado&&c.tx&&!c.metodoFinal;
function chamada(P){const c=P.cfg,s=P.s;
 if(bootFalha(c)){P.flash('ctx','alert');return}
 s.n++;P.count('cham');const erro=P.rand()<c.erro/100;
 let k,why;
 if(!intercepta(c)){ // sem transação: cada save é autocommit
  if(erro){k='fail';why='parcial';P.count('parcial');s.pedidos++;P.log('inconsistencia',{motivo:!c.gerenciado?'objeto criado com new: sem proxy':c.metodoFinal?'método final: proxy não intercepta':'sem @Transactional'})}
  else{k='ok';why='autocommit';s.pedidos++;s.aud++;P.count('commit')}}
 else if(erro){const rb=!c.checked||c.rollbackFor;
  if(rb){P.count('rollback');k='mid';why='rollback';
   if(c.selfCall){P.count('audPerd');k='fail';why='auditoria perdida (this.)';P.log('auditoria-perdida',{})}else{s.aud++}}
  else{P.count('commitInd');s.pedidos++;s.aud++;k='fail';why='commit com exceção checked';P.log('commit-indevido',{})}}
 else{P.count('commit');s.pedidos++;s.aud++;k='ok';why='commit'}
 P.win('cham',k);
 const viaProxy=c.gerenciado;const adv=intercepta(c);
 const fim=()=>{if(adv)P.send('tm','db',k==='ok'?'ok':k==='mid'?'mid':'fail')};
 const aud=()=>c.selfCall?P.send('alvo','interno','mid',()=>P.send('interno','db',k==='fail'&&why.startsWith('aud')?'fail':'ok',fim)):P.send('alvo','proxy','ok',()=>{P.send('interno','db','ok');fim()});
 P.send('cli','proxy',viaProxy?'ok':'fail',()=>{
  if(adv)P.send('adv','tm','mid');
  P.send('proxy','adv',adv?'ok':'blocked',()=>P.send('adv','alvo',adv?'ok':'fail',()=>P.send('alvo','db',erro&&!adv?'fail':'mid',aud)))})}

const palco={
 nodes:[
  {id:'cli',label:'Controller',x:.1,y:.16},{id:'proxy',label:'Proxy',x:.36,y:.16},{id:'adv',label:'TxAdvice',x:.62,y:.16},{id:'alvo',label:'Service',x:.88,y:.16},
  {id:'cfg',label:'AutoConfig',x:.1,y:.5},{id:'ctx',label:'Container',x:.36,y:.5},{id:'tm',label:'TxManager',x:.62,y:.5},
  {id:'interno',label:'Auditoria',x:.62,y:.84},{id:'db',label:'Banco',x:.88,y:.84}],
 edges:[{from:'cli',to:'proxy'},{from:'proxy',to:'adv'},{from:'adv',to:'alvo'},{from:'cfg',to:'ctx'},{from:'ctx',to:'proxy'},
  {from:'adv',to:'tm',dash:true},{from:'tm',to:'db'},{from:'alvo',to:'db'},{from:'alvo',to:'interno',dash:true,show:c=>c.selfCall},
  {from:'alvo',to:'proxy',bend:-.18,show:c=>!c.selfCall},{from:'interno',to:'db'}],
 defaults:{rps:4,erro:30,tx:true,gerenciado:true,checked:false,rollbackFor:false,selfCall:false,metodoFinal:false,jdk:false,injClasse:false},
 controls:[
  {type:'range',key:'rps',label:'Chamadas por segundo',min:0,max:10},
  {type:'range',key:'erro',label:'Chamadas que lançam exceção',min:0,max:80,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'tx',label:'@Transactional em criar()'},
  {type:'toggle',key:'gerenciado',label:'Service',onTxt:'bean do container',offTxt:'new PedidoService()'},
  {type:'toggle',key:'checked',label:'Exceção',onTxt:'checked (Exception)',offTxt:'RuntimeException'},
  {type:'toggle',key:'rollbackFor',label:'rollbackFor = Exception.class'},
  {type:'toggle',key:'selfCall',label:'Auditoria chamada',onTxt:'this.registrar()',offTxt:'outro bean'},
  {type:'toggle',key:'metodoFinal',label:'criar() é final'},
  {type:'toggle',key:'jdk',label:'Proxy',onTxt:'JDK (interface)',offTxt:'CGLIB (subclasse)'},
  {type:'toggle',key:'injClasse',label:'Injeção',onTxt:'pela classe',offTxt:'pela interface'}],
 presets:[
  {label:'Tudo certo',cfg:{}},
  {label:'Derrubar o proxy: new',cfg:{gerenciado:false}},
  {label:'Auto-invocação',cfg:{selfCall:true,erro:40}},
  {label:'Exceção checked',cfg:{checked:true,erro:40}},
  {label:'Método final',cfg:{metodoFinal:true}},
  {label:'Boot quebra: JDK + classe',cfg:{jdk:true,injClasse:true}}],
 counters:[
  {key:'commit',label:'Commits'},
  {key:'rollback',label:'Rollbacks',tone:'mid'},
  {key:'parcial',label:'Gravações parciais',tone:'fail'},
  {key:'audPerd',label:'Auditoria perdida',tone:'fail'},
  {key:'commitInd',label:'Commit com erro',tone:'fail'},
  {key:'bootC',label:'Contexto',get:P=>bootFalha(P.cfg)?'falhou ao subir':'no ar',dep:['cham']}],
 windows:[{key:'cham',label:'Últimas chamadas',size:12}],
 legend:[['ok','commit correto'],['mid','rollback correto'],['fail','inconsistência'],['mute','advice não executou']],
 configNome:'PedidoService.java + config (simulação)',
 init(P){return {n:0,pedidos:0,aud:0}},
 tick(P){const c=P.cfg;if(c.rps>0)P.every('ch',1/c.rps,()=>chamada(P))},
 paint(P){const c=P.cfg,bf=bootFalha(c);
  P.node('cfg',{st:'on',sub:'Boot 4'});
  P.node('ctx',{st:bf?'alert':'on',sub:bf?'BeanNotOfRequiredType':'pronto'});
  P.node('cli',{st:bf?'off':'on',sub:c.rps+'/s'});
  P.node('proxy',{st:bf?'off':!c.gerenciado?'off':'on',sub:!c.gerenciado?'não existe':c.jdk?'JDK':'CGLIB'});
  P.node('adv',{st:intercepta(c)?'on':'off',sub:intercepta(c)?'@Transactional':c.metodoFinal?'final: pulado':'inativo'});
  P.node('alvo',{st:bf?'off':'on',sub:c.metodoFinal?'final criar()':'criar()'});
  P.node('interno',{st:c.selfCall?'mid':'on',sub:c.selfCall?'this. (sem proxy)':'REQUIRES_NEW'});
  P.node('tm',{st:intercepta(c)?'on':'off',sub:intercepta(c)?'JpaTxManager':'—'});
  P.node('db',{st:(P.c.parcial||P.c.commitInd)?'alert':'on',sub:P.s.pedidos+' ped · '+P.s.aud+' aud'})},
 configText(c){return [
  '// PedidoService.java (simulação didática)',
  '@Service',
  'public class PedidoService implements CriarPedidoUseCase {',
  '  '+(c.tx?'@Transactional'+(c.rollbackFor?'(rollbackFor = Exception.class)':''):'// sem @Transactional'),
  '  public '+(c.metodoFinal?'final ':'')+'Pedido criar(Cmd cmd)'+(c.checked?' throws Exception':'')+' {',
  '    repo.save(pedido);',
  '    '+(c.selfCall?'this.registrar(pedido);       // não passa pelo proxy':'auditoria.registrar(pedido); // outro bean, via proxy'),
  '    if (erro) throw new '+(c.checked?'Exception':'IllegalStateException')+'("falhou");',
  '  }',
  '}',
  '// quem chama',
  (c.gerenciado?'private final CriarPedidoUseCase servico;  // injetado':'var servico = new PedidoService(repo);     // fora do container'),
  (c.injClasse?'@Autowired PedidoService alvo;   // pela classe':'@Autowired CriarPedidoUseCase alvo; // pela interface'),
  'spring.aop.proxy-target-class: '+(!c.jdk)+'   # Boot: true por padrão',
  '# carga: '+c.rps+' chamadas/s, '+c.erro+'% com exceção'].join('\n')},
 leitura(P){const c=P.cfg,t=[];
  if(bootFalha(c))return 'O contexto <b>não subiu</b>: com proxy JDK, o bean é um <code>$Proxy</code> que implementa só a interface; injetar pela classe concreta falha com BeanNotOfRequiredTypeException.';
  t.push(intercepta(c)?'As chamadas passam pelo <b>proxy</b> e o TransactionInterceptor abre a transação antes de criar().':'<b>Nenhuma transação</b> está sendo aberta: '+(!c.gerenciado?'o objeto foi criado com new, fora do container, então não há proxy.':c.metodoFinal?'criar() é final; a subclasse CGLIB não consegue sobrescrever e o advice é pulado.':'falta @Transactional.'));
  if(P.c.parcial)t.push(`<b>${P.c.parcial}</b> gravação(ões) parcial(is): o pedido ficou no banco mesmo com exceção.`);
  if(P.c.audPerd)t.push(`<b>${P.c.audPerd}</b> auditoria(s) perdida(s): this.registrar() não passa pelo proxy, o REQUIRES_NEW é ignorado e o rollback leva a auditoria junto.`);
  if(P.c.commitInd)t.push(`<b>${P.c.commitInd}</b> commit(s) com exceção checked: por padrão só RuntimeException e Error disparam rollback.`);
  if(P.c.rollback&&!P.c.audPerd)t.push(`<b>${P.c.rollback}</b> rollback(s) corretos, com auditoria preservada.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['IoC (inversão de controle)','Quem cria e liga os objetos é o container, não o seu código.','O ApplicationContext lê definições de bean (componentes escaneados, @Bean, auto-configurações, BeanRegistrar) e decide ordem de criação, injeção e ciclo de vida. Só objeto criado pelo container ganha proxy, advice e callbacks.','Uma montadora: você desenha a peça; a linha de montagem decide quando instalar.','<code>new PedidoService(repo)</code> funciona, mas é um objeto “civil”: sem @Transactional, sem métricas, sem @Async.'],
 ['DI (injeção de dependência)','O objeto recebe o que precisa, em vez de buscar.','Prefira injeção por construtor (campos final, testável sem Spring, ciclo detectado no startup). Injeção por campo esconde dependências e só funciona via reflexão.','A cozinha recebe os ingredientes na bancada; o cozinheiro não vai ao mercado.','Na hexagonal, o caso de uso recebe a porta <code>ConsultarMargemPort</code>; o adaptador JPA é injetado pelo container.'],
 ['Bean e escopo','Objeto gerenciado pelo container, com escopo singleton (padrão), prototype, request, session.','Singleton = uma instância compartilhada por todas as threads: campo mutável vira bug de concorrência. Prototype dentro de singleton é injetado uma vez só (use ObjectProvider).','Um bebedouro compartilhado (singleton) × copo descartável (prototype).','<code>@Service</code> com <code>private Pedido atual;</code> mistura pedidos de requisições diferentes.'],
 ['Ciclo de vida','Instanciar → popular dependências → Aware → BeanPostProcessor (before) → @PostConstruct / afterPropertiesSet → BeanPostProcessor (after) → pronto → @PreDestroy.','É no “after” que os post-processors de AOP trocam o bean por um proxy. Por isso, dentro do @PostConstruct, <code>this</code> ainda é o objeto cru: chamar um método @Transactional dali não abre transação.','Carro saindo da fábrica: monta, testa, recebe a película (proxy) no fim, e só então vai para a rua.','Cache aquecido no @PostConstruct chamando método @Transactional: roda sem transação. Use ApplicationReadyEvent.'],
 ['Proxy JDK','Objeto gerado em runtime que implementa as interfaces do bean e delega via InvocationHandler.','Só intercepta métodos de interface. O bean injetado é um <code>$Proxy</code>: injetar pela classe concreta falha.','Um recepcionista que só atende pelos ramais listados.','<code>spring.aop.proxy-target-class=false</code> + bean com interface.'],
 ['Proxy CGLIB','Subclasse gerada em runtime que sobrescreve os métodos do bean.','Padrão do Spring Boot (proxy-target-class=true). Não intercepta métodos final, private ou static; em método final a chamada roda no próprio proxy, cujos campos são nulos (NPE comum). Classes final não podem ser proxiadas.','Um dublê que imita o ator, menos nas cenas que o contrato proíbe (final).','<code>PedidoService$$SpringCGLIB$$0</code> no stack trace.'],
 ['AOP e advice','Lógica transversal (transação, segurança, cache, métricas, retry) aplicada em volta do método pelo proxy.','Pointcut decide onde; advice decide o quê (around, before, after). Vários advices formam uma cadeia ordenada (@Order). @Transactional, @Cacheable, @Async, @Retryable e @ConcurrencyLimit são todos advices de proxy.','Seguranças em fila na porta do evento: cada um checa uma coisa antes de você entrar.','TransactionInterceptor abre a transação, chama o método, faz commit ou rollback.'],
 ['@Transactional','Advice que associa uma transação à thread durante a chamada do método.','Propagation (REQUIRED padrão, REQUIRES_NEW suspende a atual), isolamento, readOnly, timeout e regras de rollback: por padrão rollback só em RuntimeException e Error; checked faz commit, a não ser que use rollbackFor.','Um cartório que só registra se todos os passos derem certo.','<code>@Transactional(rollbackFor = Exception.class)</code>.'],
 ['Auto-invocação','Um método do bean chamando outro do mesmo bean via <code>this</code>.','A chamada não passa pelo proxy: nenhum advice roda no método chamado. Vale para @Transactional, @Async, @Cacheable, @Retryable e @ConcurrencyLimit.','Ligar do seu próprio ramal para você mesmo: a recepção nunca fica sabendo.','<code>this.registrar()</code> com REQUIRES_NEW: a auditoria entra na transação de fora e some no rollback.'],
 ['Auto-configuration','Configurações condicionais do Spring Boot que criam beans se as condições baterem.','Listadas em <code>META-INF/spring/...AutoConfiguration.imports</code>; usam @ConditionalOnClass, @ConditionalOnMissingBean, @ConditionalOnProperty. Seu bean vence: a auto-config recua. No Boot 4 ficaram em módulos por tecnologia.','Um mordomo que só arruma a mesa se você não arrumou.','Definir seu próprio <code>DataSource</code> desliga o da auto-configuração. <code>--debug</code> mostra o relatório de condições.']];

const CASES=[
 {q:'Case 1 · Transação que não existe',ctx:'Um job instancia o serviço com new para “ficar mais simples” e grava pedido + itens. Uma falha no meio deixa pedidos sem itens. Hipotético.',
  o:[['Pôr @Transactional em mais métodos','Não muda nada: o objeto não é do container, não há proxy.','warn'],['Injetar o serviço (bean) no job','O proxy passa a existir e a transação envolve pedido e itens. <b>Recomendada.</b>'],['Usar TransactionTemplate dentro do serviço','Funciona sem proxy; útil quando a transação precisa ser explícita.','mid']],
  sol:'<p>Regra: anotações de proxy só funcionam em objetos criados pelo container e chamados de fora. Teste de integração com falha no meio pega isso.</p>'},
 {q:'Case 2 · Auditoria que some',ctx:'criarPedido() é @Transactional e chama this.registrarAuditoria() com REQUIRES_NEW para guardar a tentativa mesmo se falhar. Em produção, pedidos com erro não têm auditoria. Hipotético.',
  o:[['Mudar a propagation para NESTED','Continua auto-invocação: nenhuma propagation roda.','warn'],['Mover registrarAuditoria() para outro bean (AuditoriaService)','A chamada passa pelo proxy e o REQUIRES_NEW suspende a transação de fora. <b>Recomendada.</b>'],['Injetar o próprio bean (self-injection) com @Lazy','Funciona, mas esconde o problema de desenho; útil só em legado.','mid'],['TransactionTemplate com PROPAGATION_REQUIRES_NEW','Explícito e sem proxy; bom quando a auditoria é parte da mesma classe.','mid']],
  sol:'<pre>@Service class AuditoriaService {\n  @Transactional(propagation = REQUIRES_NEW)\n  public void registrar(Pedido p) { ... }\n}</pre><p>Na hexagonal isso já sai natural: auditoria é uma porta de saída com adaptador próprio.</p>'},
 {q:'Case 3 · Migração para Spring Boot 4',ctx:'Serviço em Boot 3.5 com javax.annotation, Jackson 2 customizado, RestTemplate e testes com @MockBean. Objetivo: Boot 4 sem big bang. Hipotético.',
  o:[['Trocar javax.annotation/javax.inject por jakarta.*','Boot 4 não aceita mais javax nessas anotações.'],['Revisar Jackson 3 (tools.jackson, JsonMapper)','Jackson 2 ainda funciona deprecado; customizações de ObjectMapper precisam migrar.'],['Starters modulares (ex.: spring-boot-starter-webmvc)','A auto-configuração foi quebrada em módulos por tecnologia.'],['Planejar RestTemplate → RestClient/HTTP interfaces','RestTemplate é deprecado no 7.1 e sai no 8.'],['@MockBean → @MockitoBean','@MockBean foi deprecado no Boot 3.4 e removido no 4.']],
  sol:'<p>Ordem segura: chegar ao último 3.5 sem warnings de deprecação, depois subir para 4.0 módulo a módulo, com o relatório de condições (<code>--debug</code>) e testes de integração.</p>'}];

window.TEMA={
id:'spring-por-dentro',titulo:'Spring por dentro',curto:'Spring por dentro',alvo:4,
premissa:'Nível assumido: intermediário (usa Spring Boot no dia a dia). Estado em dez/2026: Spring Framework 7.x, Spring Boot 4.x. PedidoService e números são hipotéticos; o palco é uma simulação.',
palco,
inicio:{titulo:'O objeto que você chama não é o objeto que você escreveu',
 lead:'O Spring cria seus objetos (IoC), entrega as dependências (DI) e, no fim do ciclo de vida, troca muitos deles por um proxy. É o proxy que abre transação, checa segurança, faz cache e retry. Entender quem é o proxy explica quase todos os “o @Transactional não funcionou”.',
 pontos:[['Por que existe','Separar regra de negócio de infraestrutura: o serviço só cria o pedido; transação, retry e métricas vêm por fora, configuráveis.'],
  ['O mecanismo','BeanPostProcessors, no fim do ciclo de vida, embrulham o bean num proxy JDK (interface) ou CGLIB (subclasse). A chamada passa por uma cadeia de advices antes de chegar ao método.'],
  ['Onde quebra','Objeto criado com new, método final ou private, chamada via this, exceção checked sem rollbackFor, injeção pela classe com proxy JDK.'],
  ['O que mudou no Boot 4 / Framework 7','Java 17 de base (25 recomendado), Jakarta EE 11, JSpecify, versionamento de API, HTTP interface groups, @Retryable e @ConcurrencyLimit no core, BeanRegistrar, @Proxyable, Jackson 3, auto-configuração modular.']]},
labIntro:'Mexa nos controles. O código do serviço ao lado muda junto: linhas em vermelho diferem do padrão.',

context:[
 {titulo:'Tudo certo: a chamada passa pelo proxy',cfg:{},texto:'O Controller chama o serviço injetado. Quem recebe é um proxy CGLIB; o TransactionInterceptor abre a transação, o serviço grava e, se der exceção de runtime, tudo volta.',olhe:'tokens passando por Proxy → TxAdvice → Service, e rollbacks violeta quando há erro.',foco:['proxy','adv']},
 {titulo:'Alguém fez new PedidoService()',cfg:{gerenciado:false},texto:'O objeto não veio do container: não tem proxy, então @Transactional é só uma anotação parada. Cada save vira autocommit; a exceção no meio deixa o pedido gravado pela metade.',olhe:'o proxy apagado e o contador de gravações parciais.',foco:['proxy','db']},
 {titulo:'Auto-invocação',cfg:{selfCall:true,erro:40},texto:'A auditoria precisa sobreviver ao rollback (REQUIRES_NEW). Mas criar() chama this.registrar(): a chamada não sai do objeto, não passa pelo proxy e a propagation é ignorada. A auditoria some junto.',olhe:'a seta tracejada Service → Auditoria e o contador de auditoria perdida.',foco:['alvo','interno']},
 {titulo:'Exceção checked',cfg:{checked:true,erro:40},texto:'O serviço lança Exception. Por padrão @Transactional só faz rollback em RuntimeException e Error. Resultado: commit mesmo com erro.',olhe:'o contador “Commit com erro” subindo.',foco:['tm','db']},
 {titulo:'Método final',cfg:{metodoFinal:true},texto:'CGLIB cria uma subclasse e sobrescreve os métodos. Método final não pode ser sobrescrito: o advice é pulado e a chamada roda no próprio proxy, cujos campos são nulos.',olhe:'o TxAdvice desligado e as gravações parciais.',foco:['adv']},
 {titulo:'Proxy JDK e injeção pela classe',cfg:{jdk:true,injClasse:true},texto:'Com proxy JDK, o bean vira um $Proxy que só implementa a interface. Quem injeta PedidoService (a classe) quebra o contexto no startup.',olhe:'o Container vermelho: nada roda.',foco:['ctx','proxy']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O núcleo do Spring é um <b>container</b> (ApplicationContext) que cria objetos, injeta dependências e aplica comportamento transversal por <b>proxies</b>. O Spring Boot acrescenta <b>auto-configuração</b>: beans criados por condição.</p>'],
  ['Por que importa','<p>Os bugs mais caros com Spring vêm de achar que a anotação “faz” algo sozinha. Quem faz é o proxy, e só quando a chamada passa por ele.</p>'],
  ['Trilha de 30 minutos por dia (6 dias)','<ol><li>Contexto: as seis cenas.</li><li>Conceitos: IoC, ciclo de vida, proxies.</li><li>Passos: startup e chamada com @Transactional.</li><li>Passos: auto-configuração e Boot 4.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['@Component × @Bean','@Component marca a sua classe para scan; @Bean é um método de fábrica, ótimo para classes de terceiros.'],
  ['BeanPostProcessor × BeanFactoryPostProcessor','O primeiro mexe em instâncias (cria proxies); o segundo mexe em definições, antes de instanciar (ex.: placeholders).'],
  ['Proxy JDK × CGLIB','Interface × subclasse. Boot usa CGLIB por padrão; @Proxyable (Framework 7) ajusta por bean.'],
  ['Transação × conexão','A transação vive na thread durante o método; a conexão é emprestada do pool e devolvida no commit/rollback.'],
  ['@Transactional na interface × na classe','Prefira na classe (ou no método da classe). Na interface só funciona com proxy por interface e gera confusão.'],
  ['readOnly × segurança','readOnly é dica de otimização (flush, driver); não impede escrita por si só.']]},
 {tipo:'tabela',titulo:'Spring Framework 7 / Spring Boot 4 (estado em dez/2026)',head:['Tema','O que mudou'],rows:[
  ['Baselines','Java 17 mínimo, Java 25 recomendado; Jakarta EE 11 (Servlet 6.1); Kotlin 2.2.'],
  ['Null safety','Anotações JSpecify em todo o portfólio.'],
  ['Registro de beans','<code>BeanRegistrar</code>: registro programático de beans (com suporte a AOT), alternativa a vários @Bean condicionais.'],
  ['Proxies','<code>@Proxyable</code> escolhe interface ou classe por bean, além do padrão global.'],
  ['Resiliência','<code>@Retryable</code>, <code>RetryTemplate</code> e <code>@ConcurrencyLimit</code> no core, com <code>@EnableResilientMethods</code>. Também são advices de proxy.'],
  ['Web','Versionamento de API de primeira classe; HTTP interface groups; RestTemplate deprecado no 7.1.'],
  ['Jackson','Jackson 3 (<code>tools.jackson</code>, <code>JsonMapper</code>); Jackson 2 deprecado.'],
  ['Boot 4','Auto-configuração modular por tecnologia; deprecações do 3.x removidas; javax.annotation/javax.inject não suportados; @MockBean removido (use @MockitoBean).']]}],

passosCfg:{rps:2,erro:30},
passos:[
 {titulo:'Startup: o ciclo de vida do bean',intro:'O que o container faz com PedidoService antes da primeira chamada.',passos:[
  {t:'Ler definições',d:'Component scan, @Bean, auto-configurações condicionais e BeanRegistrar viram BeanDefinitions.',foco:['cfg','ctx'],caminho:['cfg','ctx']},
  {t:'BeanFactoryPostProcessor',d:'Antes de instanciar, ajusta definições (placeholders, condições).',foco:['ctx']},
  {t:'Instanciar e injetar',d:'Chama o construtor com as dependências resolvidas. Ciclo entre construtores falha aqui, cedo.',code:'@Service\nclass PedidoService {\n  PedidoService(PedidoRepository repo, AuditoriaService aud) { ... }\n}',foco:['ctx','alvo']},
  {t:'Inicialização',d:'Aware callbacks, BPP before, @PostConstruct. <code>this</code> ainda é o objeto cru: nada de proxy aqui.',foco:['alvo'],estado:['objeto cru','objeto inicializado']},
  {t:'BPP after: nasce o proxy',d:'AbstractAutoProxyCreator vê @Transactional e devolve um proxy no lugar do bean. É ele que vai para o contexto e para quem injeta.',foco:['ctx','proxy'],caminho:['ctx','proxy'],estado:['PedidoService','PedidoService$$SpringCGLIB$$0']},
  {t:'Pronto e destruição',d:'O contexto publica ContextRefreshedEvent / ApplicationReadyEvent. No shutdown, @PreDestroy.',foco:['proxy','adv','alvo']}]},
 {titulo:'Uma chamada com @Transactional',passos:[
  {t:'Controller chama a interface',d:'Quem atende é o proxy.',foco:['cli','proxy'],caminho:['cli','proxy']},
  {t:'Cadeia de advices',d:'O proxy monta a cadeia (TransactionInterceptor, e outros por @Order).',foco:['proxy','adv'],caminho:['proxy','adv']},
  {t:'getTransaction()',d:'O PlatformTransactionManager pega uma conexão, desliga autocommit e prende a transação à thread.',foco:['adv','tm'],caminho:['adv','tm'],tipo:'mid',code:'TransactionStatus st = txManager.getTransaction(def);\n→ conexão.setAutoCommit(false)'},
  {t:'Método real',d:'Só agora o seu código roda.',foco:['alvo'],caminho:['adv','alvo','db'],tipo:'mid'},
  {t:'Commit ou rollback',d:'Retorno normal: commit. RuntimeException/Error: rollback. Checked: commit, salvo rollbackFor.',foco:['tm','db'],caminho:['tm','db'],code:'try { r = invocation.proceed(); }\ncatch (Throwable ex) { completeAfterThrowing(ex); throw ex; } // rollback se a regra mandar\ncommitTransactionAfterReturning(st);'}]},
 {titulo:'Auto-invocação',passos:[
  {t:'O código',d:'Parece certo.',code:'@Transactional\npublic Pedido criar(Cmd c) {\n  repo.save(p);\n~ this.registrar(p);   // REQUIRES_NEW ignorado\n}\n@Transactional(propagation = REQUIRES_NEW)\npublic void registrar(Pedido p) { ... }',foco:['alvo']},
  {t:'Por que falha',d:'O proxy só existe do lado de fora. Dentro do objeto, this é o alvo cru.',foco:['alvo','interno'],caminho:['alvo','interno'],tipo:'fail',cfg:{selfCall:true,erro:40}},
  {t:'Correção',d:'Outro bean (melhor), TransactionTemplate explícito, ou, em último caso, self-injection.',foco:['alvo','proxy'],caminho:['alvo','proxy'],cfg:{selfCall:false,erro:40},code:'+ private final AuditoriaService auditoria;\n+ auditoria.registrar(p);  // passa pelo proxy'}]},
 {titulo:'Auto-configuração',passos:[
  {t:'@SpringBootApplication',d:'= @SpringBootConfiguration + @EnableAutoConfiguration + @ComponentScan.',foco:['cfg']},
  {t:'Lista de candidatas',d:'Cada módulo declara suas classes em <code>META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports</code>. No Boot 4, módulos por tecnologia.',foco:['cfg','ctx'],caminho:['cfg','ctx']},
  {t:'Condições',d:'@ConditionalOnClass (lib no classpath?), @ConditionalOnMissingBean (você já definiu?), @ConditionalOnProperty.',code:'@AutoConfiguration\n@ConditionalOnClass(DataSource.class)\nclass DataSourceAutoConfiguration {\n  @Bean @ConditionalOnMissingBean\n  DataSource dataSource(...) { ... }\n}',foco:['cfg']},
  {t:'Seu bean vence',d:'Definiu o seu? A auto-configuração recua. Para depurar: <code>--debug</code> ou o endpoint <code>/actuator/conditions</code>.',foco:['ctx']}]},
 {titulo:'Novidades do Framework 7',passos:[
  {t:'BeanRegistrar',d:'Registro programático, amigável a AOT.',code:'class MeusBeans implements BeanRegistrar {\n  public void register(BeanRegistry r, Environment env) {\n    r.registerBean("margem", MargemAdapter.class);\n  }\n}\n@Configuration @Import(MeusBeans.class) class Cfg {}',foco:['cfg','ctx']},
  {t:'@Proxyable',d:'Escolhe o tipo de proxy por bean.',code:'@Service\n+ @Proxyable(INTERFACES)\nclass PedidoService implements CriarPedidoUseCase { ... }',foco:['proxy']},
  {t:'Resiliência no core',d:'@Retryable e @ConcurrencyLimit são advices: valem as mesmas regras de proxy (nada de this).',code:'@EnableResilientMethods\n@Retryable(maxRetries = 3, delay = 200, jitter = 50)\npublic Margem consultar(String cpf) { ... }',foco:['adv']}]}],

cenarios:[
 Q('Um job cria o serviço com new e 30% das chamadas falham no meio. O que fica no banco?',['Nada: @Transactional faz rollback','Pedidos gravados pela metade','O Spring lança erro no startup','Só auditorias'],1,
  'Sem container, sem proxy: a anotação não tem quem a execute. Cada save é autocommit.',
  {titulo:'Serviço criado com new',situacao:'Objeto fora do container, 30% de falhas.',skill:'ioc',antes:{},setup:{gerenciado:false},rotulo:'new PedidoService()',ate:P=>(P.c.parcial||0)>=3,tempo:12,resultado:P=>`${P.c.parcial||0} gravações parciais, ${P.c.rollback||0} rollbacks.`,erros:['Pôr @Transactional em mais lugares.','Achar que @Service na classe basta: quem instancia é que importa.']}),
 Q('criar() chama this.registrar() (REQUIRES_NEW) e 40% falham. A auditoria das falhas…',['É salva, REQUIRES_NEW garante','Some no rollback: o REQUIRES_NEW nem roda','Duplica','Trava o banco'],1,
  'Auto-invocação não passa pelo proxy; a auditoria vira parte da transação de fora.',
  {titulo:'Auto-invocação',situacao:'Auditoria chamada via this.',skill:'self',setup:{selfCall:true,erro:40},rotulo:'this.registrar()',ate:P=>(P.c.audPerd||0)>=3,tempo:12,resultado:P=>`${P.c.audPerd||0} auditorias perdidas.`,erros:['Trocar a propagation.','Pôr @Transactional na classe inteira.']}),
 Q('Sem nenhuma exceção (erro 0%), a auto-invocação causa algum sintoma visível?',['Sim, erro no log','Não: tudo commita junto e o bug fica escondido até a primeira falha','Sim, deadlock','Sim, NPE'],1,
  'O defeito só aparece no caminho infeliz. Teste o rollback.',
  {titulo:'Bug silencioso',situacao:'Auto-invocação sem falhas.',skill:'self',setup:{selfCall:true,erro:0},rotulo:'erro 0%',ate:P=>(P.c.commit||0)>=6,tempo:8,resultado:P=>`${P.c.commit||0} commits, ${P.c.audPerd||0} auditorias perdidas.`,erros:['Considerar o código validado porque “funciona em homologação”.']}),
 Q('O serviço lança Exception (checked) em 40% das chamadas. O que o TxManager faz?',['Rollback','Commit, porque a regra padrão só reverte RuntimeException e Error','Retry','Nada'],1,
  'Regra herdada do EJB. Use rollbackFor ou exceções de runtime.',
  {titulo:'Exceção checked',situacao:'throws Exception sem rollbackFor.',skill:'rollback',setup:{checked:true,erro:40},rotulo:'checked',ate:P=>(P.c.commitInd||0)>=3,tempo:12,resultado:P=>`${P.c.commitInd||0} commits com exceção.`,erros:['Achar que qualquer exceção reverte.','Capturar a exceção dentro do método: aí nem o advice fica sabendo.']}),
 Q('criar() virou final (com CGLIB). O que acontece?',['Funciona igual','O advice é pulado: sem transação (e, se usar campos, NPE)','Erro de compilação','O Spring troca para proxy JDK'],1,
  'Subclasse não sobrescreve final; a chamada roda no próprio proxy.',
  {titulo:'Método final',situacao:'criar() final, CGLIB.',skill:'proxies',setup:{metodoFinal:true},rotulo:'final',ate:P=>(P.c.parcial||0)>=2,tempo:12,resultado:P=>`${P.c.parcial||0} gravações parciais.`,erros:['Kotlin: classes e métodos são final por padrão (o plugin kotlin-spring abre).']}),
 Q('Proxy JDK e alguém injeta PedidoService (a classe). O que acontece?',['Funciona','O contexto não sobe: BeanNotOfRequiredTypeException','Só o advice falha','Vira CGLIB'],1,
  'O bean é um $Proxy que implementa só a interface.',
  {titulo:'JDK + classe',situacao:'proxy-target-class=false e injeção pela classe.',skill:'proxies',setup:{jdk:true,injClasse:true},rotulo:'JDK + classe',tempo:4,resultado:P=>'Contexto: '+(bootFalha(P.cfg)?'falhou ao subir.':'no ar.'),erros:['Desligar proxy-target-class sem revisar quem injeta classe.']})],

skills:[
 {id:'ioc',nome:'IoC, DI e ciclo de vida',curto:'IoC',
  main:Q('O serviço foi criado com new. O que acontece com @Transactional?',['Funciona','Não faz nada: sem container, sem proxy','Lança exceção'],1,'Só beans do container ganham proxy.',{setup:{gerenciado:false},rotulo:'new',ate:P=>(P.c.parcial||0)>=2,tempo:10,resultado:P=>`${P.c.parcial||0} parciais.`}),
  nar:Q('Em que fase do ciclo de vida o proxy é criado?',['No construtor','No BeanPostProcessor after-initialization','No @PreDestroy'],1,'Depois do @PostConstruct.'),
  devil:Q('Chamar um método @Transactional do próprio @PostConstruct abre transação, certo?',['Certo','Não: o proxy ainda não existe e é chamada via this','Só em CGLIB'],1,'Use ApplicationReadyEvent ou outro bean.'),
  explica:'O container cria (IoC), injeta (DI, de preferência por construtor) e inicializa o bean; no <b>BeanPostProcessor after</b> troca o bean por um proxy. Objeto criado com <code>new</code> fica de fora de tudo isso.',
  reteste:Q('Singleton com campo mutável <code>private Pedido atual</code>. Risco?',['Nenhum','Requisições simultâneas compartilham o campo','Só em prototype'],1,'Uma instância, várias threads.'),
  tarefa:{texto:'Com 30% de falhas, chegue a <b>4 rollbacks</b> e <b>nenhuma gravação parcial</b>.',setup:{gerenciado:false,erro:30},check:P=>(P.c.rollback||0)>=4&&!(P.c.parcial),dica:'Quem cria o objeto? Ajuste e reinicie o palco.',ok:'Bean do container: proxy, transação, rollback.'}},
 {id:'proxies',nome:'Proxies JDK e CGLIB',curto:'Proxies',
  main:Q('Proxy JDK com injeção pela classe concreta. Resultado?',['Funciona','Contexto não sobe','Só perde a transação'],1,'$Proxy não é subtipo da classe.',{setup:{jdk:true,injClasse:true},rotulo:'JDK + classe',tempo:4,resultado:P=>bootFalha(P.cfg)?'Contexto falhou.':'Contexto no ar.'}),
  nar:Q('O Spring Boot usa por padrão…',['JDK','CGLIB (proxy-target-class=true)','Nenhum'],1,'Desde o Boot 2.0.'),
  devil:Q('Com CGLIB dá para interceptar qualquer método, inclusive private e final, certo?',['Certo','Não: subclasse não sobrescreve final nem private','Só private'],1,'Final e private ficam de fora.'),
  explica:'<b>JDK</b>: implementa interfaces; só métodos de interface; injete pela interface. <b>CGLIB</b>: subclasse; padrão no Boot; não intercepta final/private/static, não proxia classe final. Framework 7: <code>@Proxyable</code> por bean.',
  reteste:Q('Kotlin com Spring: por que o plugin kotlin-spring (all-open) existe?',['Performance','Classes Kotlin são final por padrão e CGLIB precisa estender','Para JDK proxy'],1,'all-open abre classes anotadas.'),
  tarefa:{texto:'<b>Mantendo a injeção pela classe</b>, faça o contexto subir e chegue a <b>8 commits</b>.',setup:{jdk:true,injClasse:true,erro:0},restricao:c=>c.injClasse,check:P=>(P.c.commit||0)>=8,dica:'Qual tipo de proxy é subtipo da classe?',ok:'CGLIB gera subclasse: injetar a classe funciona.'}},
 {id:'self',nome:'Auto-invocação',curto:'this.',
  main:Q('this.registrar() com REQUIRES_NEW e falhas. A auditoria…',['Sobrevive','Some no rollback'],1,'Não passa pelo proxy.',{setup:{selfCall:true,erro:40},rotulo:'this.',ate:P=>(P.c.audPerd||0)>=2,tempo:10,resultado:P=>`${P.c.audPerd||0} perdidas.`}),
  nar:Q('Por onde passa uma chamada this.metodo()?',['Pelo proxy','Direto no objeto alvo'],1,'O proxy está fora.'),
  devil:Q('Basta trocar REQUIRES_NEW por NESTED, certo?',['Certo','Não: nenhuma propagation roda sem o proxy'],1,'O problema é o caminho, não o atributo.'),
  explica:'Advices só rodam quando a chamada atravessa o proxy. <code>this.x()</code> não atravessa. Mova o método para outro bean, use TransactionTemplate, ou (legado) self-injection com @Lazy. Vale também para @Async, @Cacheable, @Retryable e @ConcurrencyLimit.',
  reteste:Q('@Async num método chamado via this. Roda em outra thread?',['Sim','Não, roda síncrono na mesma thread'],1,'Mesma regra.'),
  tarefa:{texto:'Com 40% de falhas, chegue a <b>5 rollbacks</b> com <b>nenhuma auditoria perdida</b>.',setup:{selfCall:true,erro:40},check:P=>(P.c.rollback||0)>=5&&!(P.c.audPerd),dica:'Mude quem chama a auditoria e reinicie o palco.',ok:'A auditoria passa pelo proxy e o REQUIRES_NEW funciona.'}},
 {id:'rollback',nome:'Regras de rollback',curto:'Rollback',
  main:Q('Exceção checked sem rollbackFor. O TxManager…',['Faz rollback','Faz commit'],1,'Padrão: rollback só em RuntimeException e Error.',{setup:{checked:true,erro:40},rotulo:'checked',ate:P=>(P.c.commitInd||0)>=2,tempo:10,resultado:P=>`${P.c.commitInd||0} commits com erro.`}),
  nar:Q('Qual exceção dispara rollback por padrão?',['IOException','IllegalStateException','Exception'],1,'Runtime.'),
  devil:Q('Capturar a exceção dentro do método e logar é seguro, a transação reverte do mesmo jeito. Certo?',['Certo','Não: o advice só vê o que escapa do método; engolir = commit'],1,'Ou setRollbackOnly().'),
  explica:'Rollback padrão: <code>RuntimeException</code> e <code>Error</code>. Checked: commit. Ajuste com <code>rollbackFor</code>/<code>noRollbackFor</code>. Exceção engolida dentro do método não chega ao advice.',
  reteste:Q('rollbackFor = Exception.class com IOException lançada. Resultado?',['Commit','Rollback'],1,'A regra agora inclui checked.'),
  tarefa:{texto:'<b>Mantendo a exceção checked</b>, faça <b>4 rollbacks</b> e <b>nenhum commit com erro</b>.',setup:{checked:true,erro:40},restricao:c=>c.checked,check:P=>(P.c.rollback||0)>=4&&!(P.c.commitInd),dica:'Uma regra no @Transactional resolve. Depois reinicie o palco.',ok:'Regra de rollback explícita.'}}],

diagnostico:[
 Q('Objeto criado com new PedidoService() tem @Transactional funcionando?',['Sim','Não','Só em CGLIB','Não sei'],1,'',{skill:'ioc'}),
 Q('Proxy padrão do Spring Boot?',['JDK','CGLIB','AspectJ','Não sei'],1,'',{skill:'proxies'}),
 Q('this.metodoTransacional() passa pelo proxy?',['Sim','Não','Só com REQUIRES_NEW','Não sei'],1,'',{skill:'self'}),
 Q('@Transactional faz rollback em exceção checked por padrão?',['Sim','Não','Só com readOnly','Não sei'],1,'',{skill:'rollback'})],

final:{pergunta:Q('Palco: proxy JDK com injeção pela classe, auto-invocação, exceção checked. O que você corrige <b>primeiro</b>?',['A regra de rollback','O contexto que não sobe (proxy/injeção), depois o caminho da auditoria e a regra de rollback','A auditoria'],1,'Sem contexto nada roda; depois os bugs silenciosos.',{setup:{jdk:true,injClasse:true,selfCall:true,checked:true,erro:40},rotulo:'serviço em pane',tempo:3}),
 tarefa:{texto:'Mantendo a <b>exceção checked</b>: contexto no ar, <b>5 rollbacks</b>, <b>zero</b> auditoria perdida, commit com erro e gravação parcial.',setup:{jdk:true,injClasse:true,selfCall:true,checked:true,erro:40},restricao:c=>c.checked,
  check:P=>(P.c.rollback||0)>=5&&!(P.c.audPerd)&&!(P.c.commitInd)&&!(P.c.parcial),dica:'Três ajustes: tipo de proxy ou injeção, quem chama a auditoria, rollbackFor. Depois “Reiniciar palco”.',ok:'Proxy certo, caminho certo, regra certa.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Escolha antes de abrir.',itens:CASES.map(c=>({q:c.q,partes:[['Cenário.',c.ctx]].concat(c.o.map(o=>[o[0]+' →',o[1],o[2]])).concat([['Solução.',c.sol,'mid']])}))}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',itens:[
  {nome:'@Async',passos:[step('1','Proxy recebe a chamada.'),step('2','AsyncExecutionInterceptor submete ao executor (virtual threads com spring.threads.virtual.enabled).'),step('3','Retorna CompletableFuture na hora.')],risco:'Via this, roda síncrono. Exceção em void @Async vai para o AsyncUncaughtExceptionHandler.'},
  {nome:'@Cacheable',passos:[step('1','Proxy calcula a chave.'),step('2','Hit: devolve do cache sem chamar o método.'),step('3','Miss: chama e guarda.')],risco:'Via this, nunca usa o cache.'},
  {nome:'Ordem de advices',passos:[step('1','@Retryable por fora, @Transactional por dentro: cada tentativa é uma transação nova.'),step('2','Invertido: a retry roda dentro de uma transação já marcada para rollback.')],fim:'Controle com @Order / order dos @Enable*.'}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['@Transactional em método private','Ignorado (CGLIB não sobrescreve; o Spring só considera métodos visíveis ao proxy).'],
  ['Classe final / Kotlin sem all-open','Não dá para proxiar; o contexto falha ou o advice some.'],
  ['Engolir exceção dentro do método','O advice não vê; commit.'],
  ['@Transactional no controller','Transação longa segurando conexão durante serialização e I/O.'],
  ['Transação em volta de chamada HTTP externa','Conexão presa pelo tempo da API; pool esgota.'],
  ['Injeção por campo em tudo','Dependências escondidas, ciclos tardios, testes que precisam de Spring.'],
  ['Prototype dentro de singleton','Injetado uma vez; use ObjectProvider<T>.getObject().']]},
  {tipo:'tabela',titulo:'Propagation (as mais usadas)',head:['Tipo','Comportamento'],rows:[['REQUIRED','Usa a atual ou cria (padrão).'],['REQUIRES_NEW','Suspende a atual e cria outra; commit independente.'],['NESTED','Savepoint dentro da atual (JDBC).'],['SUPPORTS','Usa se houver; senão roda sem.'],['MANDATORY','Exige uma atual.'],['NEVER / NOT_SUPPORTED','Proíbe / suspende.']]},
  {tipo:'tabela',titulo:'Proxy JDK × CGLIB',head:['Critério','JDK','CGLIB'],rows:[['Como','Implementa interfaces','Subclasse'],['Requer','Interface','Classe não final'],['Intercepta','Métodos de interface','Públicos/protegidos não final'],['Injeção pela classe','Falha','Funciona'],['Padrão no Boot','Não','Sim']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','IoC · DI por construtor · Bean e escopo'],['Dependentes','Ciclo de vida · BeanPostProcessor · Proxy JDK/CGLIB · AOP'],['Avançados','@Transactional (propagation, rollback) · Auto-invocação · Auto-configuração condicional · BeanRegistrar e AOT']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “JPA e transações”','Lab “Threads e virtual threads” (@ConcurrencyLimit)','Spring Security: filtros e proxies de método','AOT e native image']},
 {tipo:'revelar',titulo:'Perguntas abertas',itens:[{q:'Explique em 30 segundos por que @Transactional não funcionou num método chamado via this.',partes:[['Resposta.','Porque o comportamento transacional mora no proxy, que está do lado de fora do objeto; this é o objeto cru, então o advice não roda.']]},{q:'Na arquitetura hexagonal, onde fica o @Transactional?',partes:[['Uma resposta.','No serviço de aplicação (caso de uso), que coordena portas; o domínio fica livre de Spring. Alguns times preferem um decorator de transação no adaptador de entrada.','mid']]}]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.spring.io/spring-framework/reference/core/aop/proxying.html">Spring · Proxying mechanisms</a>','<a href="https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html">Spring · Declarative transactions</a>','<a href="https://docs.spring.io/spring-framework/reference/core/beans/java/programmatic-bean-registration.html">Spring 7 · Programmatic bean registration</a>','<a href="https://www.infoq.com/news/2025/11/spring-7-spring-boot-4">InfoQ · Spring 7 e Boot 4</a>']}]
};
})();
