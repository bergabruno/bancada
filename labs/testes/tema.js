/* Tema: Testes (pirâmide, TDD, caracterização, dublês, Testcontainers, contrato, flakiness) — o motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const last=(w,n)=>(w||[]).slice(-n);
const TB=['misto','lógica','SQL/mapeamento','contrato de API'];
const tempo=c=>c.unit*.2+c.integ*(c.tc?1.5:.8)+c.e2e*4+(c.contrato?.5:0)+(c.carac?.5:0);
const fmtM=v=>v.toFixed(1).replace('.',',')+' min';

/* ---------- simulação ---------- */
function fim(P,k,why,tipo){P.win('commits',k);P.count(k==='fail'?'escapou':k==='mid'?'falso':'okN');if(k==='ok'&&tipo)P.count('pego');P.log('commit',{k,why,tipo})}
function commit(P){const c=P.cfg,refat=P.rand()<c.refator/100;let tipo=null;
 const pBug=c.tdd?.15:.3;
 if(refat){if(P.rand()<.5)tipo='legado'}else if(P.rand()<pBug){{const t=c.tipoBug?['logica','sql','contrato'][c.tipoBug-1]:(()=>{const r=P.rand();return r<.55?'logica':r<.8?'sql':'contrato'})();tipo=t}}
 else if(c.tipoBug&&!refat&&P.rand()<.6)tipo=['logica','sql','contrato'][c.tipoBug-1];
 const brittle=c.mockTudo&&P.rand()<.35,flaky=P.rand()<c.e2e*c.flaky/100*.4;
 const det={unit:0,integ:0,cont:0,e2e:0};
 if(tipo==='logica'){det.unit=c.unit>0?Math.min(.97,c.unit/6)*(c.mockTudo?.6:1):0;det.e2e=c.e2e>0?.5:0}
 if(tipo==='sql'){det.integ=c.integ>0?(c.tc?.95:.4):0;det.e2e=c.e2e>0?.3:0}
 if(tipo==='contrato'){det.cont=c.contrato?.97:0;det.e2e=c.e2e>=3?.5:0}
 if(tipo==='legado'){det.unit=c.carac?.97:.15}
 const st=['unit','integ','cont','e2e'];
 const go=i=>{const n=st[i];
  if(i===0&&brittle){P.flash('unit','mid');fim(P,'mid','mock quebrou com refatoração sem bug (teste frágil)',tipo);return}
  if(P.rand()<det[n]){P.flash(n,'alert');P.count('pegoEm_'+n);fim(P,'ok','bug pego em '+n,tipo);return}
  if(n==='e2e'&&flaky){P.flash('e2e','mid');fim(P,'mid','E2E instável falhou sem bug',tipo);return}
  if(i===st.length-1){P.send('e2e','prod',tipo?'fail':'ok',()=>{if(tipo)P.flash('prod','alert');fim(P,tipo?'fail':'ok',tipo?'bug de '+tipo+' chegou à produção':'limpo',null)});return}
  P.send(n,st[i+1],tipo?'mid':'ok',()=>go(i+1))};
 const ini=refat?['legado','carac','unit']:['dev','unit'];
 if(refat&&c.carac)P.flash('carac','on');
 P.path(ini,tipo?'mid':'ok',()=>go(0))}

const palco={
 nodes:[
  {id:'dev',label:'Commit',x:.1,y:.16},{id:'unit',label:'Unitários',x:.36,y:.16},{id:'integ',label:'Integração',x:.62,y:.16},{id:'cont',label:'Contrato',x:.88,y:.16},
  {id:'carac',label:'Caracteriz',x:.1,y:.5},{id:'dubles',label:'Dublês',x:.36,y:.5},{id:'tc',label:'Container',x:.62,y:.5},{id:'e2e',label:'E2E',x:.88,y:.5},
  {id:'legado',label:'Refatoração',x:.1,y:.84},{id:'prod',label:'Produção',x:.88,y:.84}],
 edges:[{from:'dev',to:'unit'},{from:'unit',to:'integ'},{from:'integ',to:'cont'},{from:'cont',to:'e2e'},{from:'e2e',to:'prod'},
  {from:'legado',to:'carac'},{from:'carac',to:'unit'},{from:'dubles',to:'unit',dash:true},{from:'tc',to:'integ',dash:true}],
 defaults:{commits:6,tipoBug:0,refator:20,unit:8,integ:3,e2e:2,flaky:5,tdd:true,mockTudo:false,carac:true,tc:true,contrato:true},
 controls:[
  {type:'range',key:'commits',label:'Commits/min',min:0,max:12},
  {type:'range',key:'tipoBug',label:'Tipo de bug',min:0,max:3,fmt:v=>TB[v]},
  {type:'range',key:'refator',label:'Commits de refatoração em legado',min:0,max:80,step:10,fmt:v=>v+'%'},
  {type:'range',key:'unit',label:'Peso: unitários',min:0,max:10},
  {type:'range',key:'integ',label:'Peso: integração',min:0,max:10},
  {type:'range',key:'e2e',label:'Peso: E2E',min:0,max:10},
  {type:'range',key:'flaky',label:'Instabilidade dos E2E',min:0,max:30,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'tdd',label:'TDD (teste antes)'},
  {type:'toggle',key:'mockTudo',label:'Dublês',onTxt:'mock de tudo',offTxt:'fakes + mocks na borda'},
  {type:'toggle',key:'carac',label:'Testes de caracterização'},
  {type:'toggle',key:'tc',label:'Banco nos testes',onTxt:'Testcontainers (real)',offTxt:'H2 em memória'},
  {type:'toggle',key:'contrato',label:'Testes de contrato'}],
 presets:[
  {label:'Pirâmide saudável',cfg:{}},
  {label:'Sorvete invertido',cfg:{unit:1,integ:1,e2e:8,flaky:10}},
  {label:'Derrubar a caracterização',cfg:{carac:false,refator:60}},
  {label:'H2 no lugar do banco real',cfg:{tc:false,tipoBug:2}},
  {label:'Sem teste de contrato',cfg:{contrato:false,tipoBug:3}},
  {label:'Mock de tudo',cfg:{mockTudo:true}}],
 counters:[
  {key:'pego',label:'Bugs pegos'},
  {key:'escapou',label:'Bugs em produção',tone:'fail'},
  {key:'falso',label:'Falsos alarmes',tone:'mid'},
  {key:'tp',label:'Pipeline',get:P=>fmtM(tempo(P.cfg)),dep:[]},
  {key:'onde',label:'Pego em',get:P=>['unit','integ','cont','e2e'].map(k=>(P.c['pegoEm_'+k]||0)).join(' · '),dep:['pego']}],
 windows:[{key:'commits',label:'Últimos commits',size:10}],
 legend:[['ok','limpo ou bug pego antes de produção'],['mid','falso alarme (frágil ou instável)'],['fail','bug em produção']],
 configNome:'pipeline de CI (simulação)',
 init(P){return {}},
 tick(P){const c=P.cfg;if(c.commits>0)P.every('c',12/c.commits,()=>commit(P))},
 paint(P){const c=P.cfg;
  P.node('dev',{st:c.commits>0?'on':'off',sub:c.tdd?'TDD':'teste depois'});
  P.node('unit',{st:c.unit?'on':'off',sub:'peso '+c.unit});
  P.node('integ',{st:c.integ?'on':'off',sub:c.tc?'banco real':'H2'});
  P.node('tc',{st:c.tc?'on':'mid',sub:c.tc?'Postgres/Oracle':'H2'});
  P.node('cont',{st:c.contrato?'on':'off',sub:c.contrato?'consumidor':'nenhum'});
  P.node('e2e',{st:c.e2e?(c.flaky>=10?'mid':'on'):'off',sub:'peso '+c.e2e+(c.flaky?' · '+c.flaky+'% inst.':'')});
  P.node('dubles',{st:c.mockTudo?'alert':'on',sub:c.mockTudo?'mock de tudo':'fakes'});
  P.node('carac',{st:c.carac?'on':'off',sub:c.carac?'congela legado':'nenhum'});
  P.node('legado',{st:c.refator?'mid':'off',sub:c.refator+'% refator'});
  P.node('prod',{st:(P.c.escapou||0)?'alert':'on',sub:(P.c.escapou||0)+' bug(s)'})},
 configText(c){return [
  '# pipeline de CI (simulação didática)',
  'estrategia: '+(c.tdd?'TDD (red → green → refactor)':'teste depois do código'),
  'suite:',
  '  unitarios: '+c.unit+'      # JUnit 5 + AssertJ, ms cada',
  '  integracao: '+c.integ+'     # '+(c.tc?'@DataJpaTest + Testcontainers (banco real)':'@DataJpaTest + H2'),
  '  contrato: '+c.contrato+'   # Spring Cloud Contract / Pact',
  '  e2e: '+c.e2e+'            # instabilidade '+c.flaky+'%',
  'dubles: '+(c.mockTudo?'Mockito.mock() para toda dependência':'fakes no domínio, mocks só na borda'),
  'legado: '+(c.carac?'testes de caracterização antes de refatorar':'refatora sem rede'),
  'tempo_estimado: '+fmtM(tempo(c)),
  '# carga (simulação)',
  'commits_por_min: '+c.commits+'   # bug foco: '+TB[c.tipoBug],
  'refatoracao_legado: '+c.refator+'%'].join('\n')},
 leitura(P){const c=P.cfg,t=[];const n=(P.c.okN||0)+(P.c.falso||0)+(P.c.escapou||0);
  if(n)t.push(`${n} commit(s): <b>${P.c.pego||0}</b> bug(s) pego(s), <b>${P.c.escapou||0}</b> em produção, <b>${P.c.falso||0}</b> falso(s) alarme(s).`);
  t.push(`Pipeline estimado: <b>${fmtM(tempo(c))}</b>.`);
  if(c.e2e>c.unit)t.push('Mais E2E que unitários: sorvete invertido, lento e instável.');
  if(c.mockTudo)t.push('Mock de tudo: testes quebram em refatoração sem bug e deixam passar bug de interação.');
  if(!c.tc)t.push('H2 não é o seu banco: SQL nativo, tipos e locks escapam.');
  if(!c.carac&&c.refator)t.push('Refatorando legado sem caracterização: mudança de comportamento passa despercebida.');
  return t.join(' ')}
};

/* ---------- código ---------- */
const TDD=`// TDD: vermelho → verde → refatora (regra hipotética de margem)
@Test void parcelaAcimaDaMargemEhRecusada() {           // 1. VERMELHO: não compila / falha
  var margem = new MargemConsignavel(Percentual.de(35));
  var d = margem.avaliar(parcela("400.00"), beneficio("1000.00"), comprometido("0.00"));
  assertThat(d.recusada()).isTrue();                    // 350 disponível < 400
}
+ // 2. VERDE: o mínimo para passar
+ Decisao avaliar(...) { return parcela.maiorQue(LIMITE.de(beneficio).menos(comprometido)) ? recusada() : aprovada(); }
// 3. REFATORA com a rede: nomes, duplicação, extrair Value Object
// Ganho principal: design testável e especificação executável; não “mais testes”.`;
const CARAC=`// Caracterização: congela o que o legado FAZ (não o que deveria fazer)
@ParameterizedTest
@CsvFileSource(resources = "/caracterizacao/parcelas-producao.csv", numLinesToSkip = 1)
void calculoLegadoNaoMuda(String cpf, BigDecimal beneficio, int prazo, String esperado) {
~ String atual = legado.calcularParcela(cpf, beneficio, prazo).toPlainString();
~ assertThat(atual).isEqualTo(esperado);   // "esperado" = saída capturada do legado
}
// Casos: amostra anonimizada de entradas reais + bordas. Estranho? Anote como suspeita
// e pergunte ao negócio: bug ou regra? Só depois refatore.
// Alternativa: approval testing (snapshot da saída inteira).`;
const DUBLES=`// Dublês (Gerard Meszaros): dummy, stub, spy, mock, fake
class FakePropostas implements PropostaRepository {      // FAKE: funciona de verdade, em memória
  private final Map<UUID, Proposta> db = new HashMap<>();
  public void salvar(Proposta p) { db.put(p.id(), p); }
  public Optional<Proposta> porId(UUID id) { return Optional.ofNullable(db.get(id)); }
}
var margem = mock(MargemPort.class);                       // STUB: resposta pronta
when(margem.consultar(any())).thenReturn(situacao("3000", "900"));

var aviso = mock(AvisoProposta.class);                     // MOCK: verifica interação
service.contratar(proposta);
~ verify(aviso).avisar(proposta);    // bom na borda (efeito colateral)
~ // ruim: verify de cada chamada interna → teste quebra a cada refatoração`;
const TC=`// Testcontainers: o banco de verdade, descartável, no teste
@DataJpaTest
@AutoConfigureTestDatabase(replace = NONE)
@Testcontainers
class PropostaJpaAdapterIT {
+ @Container @ServiceConnection                 // Spring Boot 3.1+: configura a datasource
+ static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine");

  @Autowired PropostaJpaAdapter adapter;
  @Test void gravaEBuscaComTiposReais() { ... }   // sequence, numeric(15,2), índices, Flyway
}
// H2 "modo Oracle/Postgres" não reproduz SQL nativo, locks, tipos e funções.
// Testcontainers 2.x reorganizou artefatos e pacotes por módulo: confira a migração.`;
const CONTRATO=`// Contrato dirigido pelo consumidor (ex.: Spring Cloud Contract, Groovy DSL)
Contract.make {
  request { method 'GET'; url '/margens/12345678900' }
  response {
    status 200
+   body(beneficio: 3000.00, comprometido: 900.00, situacao: 'ATIVO')
    headers { contentType applicationJson() }
  }
}
// Provedor: gera testes a partir do contrato e roda no CI dele.
// Consumidor: usa o stub gerado (WireMock) nos testes dele.
// Mudou "comprometido" para "valorComprometido"? O build do PROVEDOR quebra antes do deploy.
// Alternativa poliglota: Pact (pact.io) com Pact Broker.`;

window.TEMA={
id:'testes',titulo:'Testes: pirâmide, TDD, legado, dublês, containers e contrato',curto:'Testes',alvo:4,
premissa:'Nível assumido: intermediário (JUnit 5, Mockito, Spring Boot). Domínio hipotético de consignado; números do palco (taxas de detecção, minutos) são um modelo ilustrativo. Ferramentas: estado em dez/2026.',
palco,
inicio:{titulo:'Teste é rede de segurança e especificação executável',
 lead:'Uma boa suíte pega o bug no lugar mais barato, roda rápido o bastante para ser usada a cada commit e só falha quando algo está errado. Cada técnica deste lab ataca uma dessas três coisas.',
 pontos:[['Pirâmide','Muitos testes pequenos e rápidos na base, menos de integração, poucos de ponta a ponta (Mike Cohn, 2009). O inverso (“sorvete”) é lento e instável.'],
  ['TDD e caracterização','TDD escreve o teste antes, para código novo. Caracterização congela o que o legado faz antes de mexer nele (Michael Feathers).'],
  ['Dublês e containers','Fakes e stubs isolam a regra; Testcontainers sobe o banco de verdade onde o banco é o que pode quebrar.'],
  ['Contrato e flakiness','Teste de contrato pega quebra de API entre serviços sem E2E. Teste instável é pior que nenhum: ensina o time a ignorar o vermelho.']]},
labIntro:'Cada commit atravessa o pipeline: unitários → integração → contrato → E2E → produção. Um bug para onde for pego (vermelho no estágio). Mexa nos pesos da suíte e nas técnicas; o contador “Pego em” mostra unit · integ · contrato · E2E.',

context:[
 {titulo:'Sorvete invertido',cfg:{unit:1,integ:1,e2e:8,flaky:10,tdd:false,mockTudo:false,carac:false,tc:false,contrato:false,refator:20},
  texto:'Quase tudo é testado por E2E: 30+ minutos de pipeline, bugs pegos tarde e falhas aleatórias que ninguém investiga mais.',olhe:'o contador Pipeline e os tokens violetas (falsos alarmes).',foco:['e2e']},
 {titulo:'A pirâmide e o TDD',cfg:{unit:8,integ:3,e2e:2,flaky:10,tdd:true,mockTudo:false,carac:false,tc:false,contrato:false,refator:20},
  texto:'A regra é testada em unitários escritos antes do código. Bugs de lógica morrem no primeiro estágio, em milissegundos.',olhe:'tokens vermelhos parando em Unitários.',foco:['unit','dev']},
 {titulo:'O legado que muda sem ninguém ver',cfg:{carac:false,refator:60,tc:false,contrato:false},
  texto:'Refatorando o cálculo legado sem rede: o comportamento muda num caso de borda e ninguém percebe até produção.',olhe:'tokens saindo de Refatoração e chegando à Produção.',foco:['legado','prod']},
 {titulo:'Caracterização primeiro',cfg:{carac:true,refator:60,tc:false,contrato:false},
  texto:'Antes de mexer, testes de caracterização capturam a saída atual para centenas de entradas. Qualquer mudança de comportamento acende.',olhe:'o nó Caracteriz ligado e os tokens parando em Unitários.',foco:['carac','unit']},
 {titulo:'H2 mente; contrato falta',cfg:{carac:true,refator:20,tc:false,contrato:false,tipoBug:0},
  texto:'O teste de repositório roda em H2 e passa; em produção a query nativa falha. E o serviço de margem mudou um campo sem avisar o consumidor.',olhe:'bugs de SQL e de contrato escapando.',foco:['integ','cont']},
 {titulo:'Containers e contrato',cfg:{carac:true,tc:true,contrato:true,refator:20,flaky:5},
  texto:'Testcontainers sobe o banco real no teste de integração; o contrato quebra o build do provedor antes do deploy.',olhe:'a janela azul e a produção limpa.',foco:['tc','cont']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Por que testes automatizados','<p>Para mudar código com confiança. O custo de um bug cresce com a distância entre onde nasceu e onde foi achado: no teste unitário custa segundos; em produção, incidente e retrabalho.</p>'],
  ['As três propriedades de um bom teste','<ul><li><b>Detecta</b> regressões reais.</li><li><b>Rápido</b> o bastante para rodar sempre.</li><li><b>Confiável</b>: só falha quando há problema (nem frágil, nem instável).</li></ul><p class="muted">Trade-off: E2E detecta muito, mas é lento e instável; unitário é rápido e confiável, mas não vê integração.</p>'],
  ['Formatos além da pirâmide','<p>“Troféu de testes” (Kent C. Dodds) dá mais peso à integração; em microsserviços fala-se em “favo” (honeycomb). A ideia comum: o maior volume onde o custo-benefício é melhor no seu contexto, e poucos E2E.</p>'],
  ['Trilha de 30 min por dia (7 dias)','<ol><li>Contexto.</li><li>Passos: TDD e pirâmide.</li><li>Passos: legado e dublês.</li><li>Passos: containers e contrato.</li><li>Lab: sorvete × pirâmide.</li><li>Cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'tabela',titulo:'Dublês de teste (Meszaros)',head:['Tipo','O que faz','Quando'],rows:[
  ['Dummy','Preenche parâmetro, nunca usado','Assinatura exige'],
  ['Stub','Devolve resposta pronta','Controlar entrada indireta (margem = 3000)'],
  ['Spy','Registra chamadas para conferir depois','Verificar efeito sem mock estrito'],
  ['Mock','Espera interações e falha se não acontecerem','Efeito colateral na borda (avisar, publicar)'],
  ['Fake','Implementação funcional simplificada','Repositório em memória, relógio fixo']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['TDD × ter testes','TDD é escrever o teste antes, em ciclos curtos; o ganho é design. Ter testes depois é cobertura.'],
  ['Mock × stub','Stub responde; mock verifica interação. Verificar tudo vira teste da implementação, não do comportamento.'],
  ['Integração × E2E','Integração testa um adaptador com a dependência real (banco). E2E atravessa o sistema inteiro.'],
  ['Contrato × E2E','Contrato verifica o acordo entre dois serviços isoladamente, sem subir ambos. E2E sobe tudo.'],
  ['Cobertura alta × suíte boa','Cobertura mede linha executada, não asserção útil. Mutation testing (PIT) mede melhor.']]}],

passosCfg:{commits:4},
passos:[
 {titulo:'TDD e pirâmide',passos:[
  {t:'Vermelho → verde → refatora',d:'Kent Beck: o teste nasce antes e falha; o código mínimo passa; a refatoração acontece com a rede armada.',code:TDD,hl:'auto',foco:['dev','unit'],caminho:['dev','unit']},
  {t:'A base da pirâmide',d:'Unitários em milissegundos pegam a lógica. O pipeline continua rápido mesmo com milhares deles.',foco:['unit'],caminho:['dev','unit','integ'],estado:['E2E pega a lógica em 30 min','unitário pega em 50 ms']},
  {t:'Poucos E2E, escolhidos',d:'E2E só para jornadas críticas (contratar, cancelar). Cada E2E a mais custa minutos e instabilidade.',foco:['e2e'],caminho:['cont','e2e','prod'],gate:'E2E instável vai para quarentena com dono e prazo, não para @Disabled eterno'}]},
 {titulo:'Legado e dublês',passos:[
  {t:'Caracterização',d:'Capture a saída atual do legado para muitas entradas. O teste afirma o que <b>é</b>, não o que deveria ser.',code:CARAC,hl:'auto',foco:['legado','carac'],caminho:['legado','carac','unit']},
  {t:'Dublês',d:'Fakes para o domínio, stubs para entradas, mocks só para efeitos na borda.',code:DUBLES,hl:'auto',foco:['dubles','unit'],caminho:['dubles','unit']}]},
 {titulo:'Containers e contrato',passos:[
  {t:'Testcontainers',d:'O teste do adaptador JPA usa o mesmo banco de produção, em container descartável.',code:TC,hl:'auto',foco:['tc','integ'],caminho:['tc','integ']},
  {t:'Contrato dirigido pelo consumidor',d:'O consumidor publica o que espera; o provedor verifica no CI dele.',code:CONTRATO,hl:'auto',foco:['cont'],caminho:['integ','cont'],gate:'provedor não faz deploy com contrato quebrado'}]}],

cenarios:[
 Q('Suíte com 8 de peso em E2E, 1 em unitários, 10% de instabilidade. O que domina?',['Bugs pegos cedo','Pipeline longo e falsos alarmes','Nada muda','Bugs de contrato'],1,
  'Sorvete invertido: o feedback chega tarde, e cada E2E instável ensina o time a reexecutar até passar.',
  {titulo:'Sorvete invertido',situacao:'Pirâmide de ponta-cabeça.',skill:'piramide',setup:{unit:1,integ:1,e2e:8,flaky:10,commits:10,tipoBug:0},rotulo:'sorvete',
   ate:P=>(P.c.falso||0)>=2,tempo:16,resultado:P=>`Pipeline ${fmtM(tempo(P.cfg))}; ${P.c.falso||0} falso(s) alarme(s).`,
   erros:['Reexecutar até passar: o instável vira normal.','Achar que E2E “testa mais”: testa tarde e mal localiza.']}),
 Q('Mock de toda dependência. Um commit só refatora (sem bug). O que acontece?',['Passa','Testes quebram mesmo sem bug','Fica mais rápido','Nada'],1,
  'Teste acoplado à implementação (verify de cada chamada) quebra a cada refatoração e não protege o comportamento.',
  {titulo:'Mock de tudo',situacao:'Mockito em toda dependência.',skill:'dubles',setup:{mockTudo:true,commits:10},rotulo:'mock de tudo',
   ate:P=>(P.c.falso||0)>=2,tempo:16,resultado:P=>`${P.c.falso||0} falha(s) sem bug.`,
   erros:['Mockar o que você não possui (cliente HTTP de terceiros) em vez de um adaptador seu.','Mockar value objects.']}),
 Q('Refatorando o cálculo legado (60% dos commits) sem caracterização. Para onde vão as mudanças de comportamento?',['São pegas no unitário','Chegam à produção','O compilador avisa','O E2E pega todas'],1,
  'Sem rede, refatoração vira reescrita às cegas. Os unitários antigos (se existem) não cobrem as bordas reais.',
  {titulo:'Refatorar sem rede',situacao:'Legado sem caracterização.',skill:'caracterizacao',setup:{carac:false,refator:60,commits:10},rotulo:'sem rede',
   ate:P=>(P.c.escapou||0)>=1,tempo:18,resultado:P=>`${P.c.escapou||0} mudança(s) de comportamento em produção.`,
   erros:['“Corrigir” o comportamento estranho junto com a refatoração: mistura duas mudanças.','Caracterizar só o caminho feliz.']}),
 Q('Testes de repositório em H2. Bugs de SQL nativo e tipos…',['São pegos','Passam no teste e quebram em produção','Não existem com JPA','São pegos pelo E2E sempre'],1,
  'H2 com “modo de compatibilidade” não é o seu banco: funções, tipos, locks e sequências diferem.',
  {titulo:'H2 no lugar do banco',situacao:'Bugs de SQL/mapeamento chegando.',skill:'containers',setup:{tc:false,tipoBug:2,commits:10,e2e:1},rotulo:'H2',
   ate:P=>(P.c.escapou||0)>=1,tempo:16,resultado:P=>`${P.c.escapou||0} bug(s) de SQL em produção.`,
   erros:['Rodar Testcontainers em todo teste unitário: lento e desnecessário.','Um container por classe de teste: use container compartilhado (singleton) para velocidade.']}),
 Q('Sem teste de contrato, o provedor renomeia um campo. Quem descobre?',['O build do provedor','O consumidor, em produção (ou num E2E, se tiver sorte)','O compilador','Ninguém'],1,
  'Contrato dirigido pelo consumidor transforma quebra de API em falha de build do provedor.',
  {titulo:'Sem contrato',situacao:'Mudanças de API sem contrato.',skill:'contrato',setup:{contrato:false,tipoBug:3,commits:10,e2e:1},rotulo:'sem contrato',
   ate:P=>(P.c.escapou||0)>=2,tempo:14,resultado:P=>`${P.c.escapou||0} quebra(s) de contrato em produção.`,
   erros:['Contrato escrito pelo provedor: testa o que ele faz, não o que o consumidor usa.','Substituir todos os E2E por contrato: jornadas críticas ainda merecem E2E.']}),
 Q('Sem TDD, a taxa de bugs de lógica…',['Cai','Sobe (o teste vem depois e cobre o que o código já faz)','Igual','Zera'],1,
  'Modelo ilustrativo: com teste antes, menos bugs nascem e os que nascem são pegos no unitário.',
  {titulo:'Teste depois',situacao:'TDD desligado, bugs de lógica.',skill:'piramide',setup:{tdd:false,tipoBug:1,commits:10,unit:3},rotulo:'teste depois',
   ate:P=>(P.c.pego||0)+(P.c.escapou||0)>=3,tempo:16,resultado:P=>`${P.c.pego||0} pego(s), ${P.c.escapou||0} em produção.`,
   erros:['TDD em spike exploratório: explore, jogue fora, depois TDD.','TDD como dogma para getter e DTO.']})],

skills:[
 {id:'piramide',nome:'Pirâmide e flakiness',curto:'Pirâmide',
  main:Q('Sorvete invertido com 10% de instabilidade. O que aparece?',['Tudo azul','Falsos alarmes e pipeline longo','Mais bugs pegos'],1,'E2E demais.',
   {setup:{unit:1,integ:1,e2e:8,flaky:10,commits:10},rotulo:'sorvete',ate:P=>(P.c.falso||0)>=1,tempo:16,resultado:P=>`${P.c.falso||0} falso(s); pipeline ${fmtM(tempo(P.cfg))}.`}),
  nar:Q('Onde a regra de margem deve ser testada principalmente?',['E2E','Unitário','Manual'],1,'Mais barato e localizado.'),
  devil:Q('E2E pega mais tipos de bug. Então mais E2E é mais seguro?',['É','Não: cada E2E custa minutos e instabilidade; o time passa a ignorar vermelho, e aí nada é seguro','Só com retry'],1,'Confiabilidade é parte da segurança.'),
  explica:'Muitos <b>unitários</b> (ms, confiáveis), alguns de <b>integração</b> (adaptadores com dependência real), poucos <b>E2E</b> (jornadas críticas). Teste instável: quarentena com dono e prazo, causa corrigida (espera fixa, dado compartilhado, ordem).',
  reteste:Q('Um E2E falha 1 em 10 vezes sem bug. Ação?',['Retry automático e esquecer','Quarentena com dono, achar a causa (sleep, dado compartilhado)','Apagar a suíte'],1,'Instável ensina a ignorar.'),
  tarefa:{texto:'Com <b>10% de instabilidade</b> nos E2E, faça os <b>últimos 8 commits</b> sem falso alarme e o <b>pipeline ≤ 16 min</b>.',setup:{unit:1,integ:1,e2e:8,flaky:10,commits:10,tipoBug:0},restricao:c=>c.flaky>=10&&c.commits>=6,
   check:P=>{const w=last(P.w.commits,8);return w.length===8&&!w.includes('mid')&&tempo(P.cfg)<=16},dica:'Mude a forma da suíte, não a instabilidade.',ok:'Pirâmide: rápido e confiável.'}},
 {id:'dubles',nome:'Dublês: mock, stub, fake',curto:'Dublês',
  main:Q('Mock de tudo e commits de refatoração. O palco mostra…',['Azul','Falhas violetas sem bug','Bugs em produção'],1,'Teste frágil.',
   {setup:{mockTudo:true,commits:10},rotulo:'mock de tudo',ate:P=>(P.c.falso||0)>=1,tempo:14,resultado:P=>`${P.c.falso||0} falha(s) sem bug.`}),
  nar:Q('Repositório em memória com Map é…',['Mock','Fake','Dummy'],1,'Funciona de verdade, simplificado.'),
  devil:Q('verify() em toda chamada não deixa o teste mais rigoroso?',['Deixa','Deixa frágil: testa como o código faz, não o que entrega; quebra a cada refatoração','Só com strict stubs'],1,'Teste comportamento, verifique interação só na borda.'),
  explica:'<b>Stub</b> responde; <b>mock</b> verifica interação; <b>fake</b> funciona em memória. Regra prática: fakes para portas do domínio, stubs para entradas, mocks só para efeitos colaterais na borda (avisar, publicar). Não mocke o que não é seu.',
  reteste:Q('Para testar que o aviso é enviado após contratar, use…',['Fake do aviso ou mock com verify (efeito na borda)','Mock do value object Dinheiro','Nada'],0,'Interação na borda é o caso do mock.'),
  tarefa:{texto:'Faça os <b>últimos 8 commits</b> saírem azuis (sem falso alarme nem bug em produção).',setup:{mockTudo:true,commits:10,tipoBug:0},restricao:c=>c.commits>=6,
   check:P=>{const w=last(P.w.commits,8);return w.length===8&&w.every(x=>x==='ok')},dica:'Os testes estão presos à implementação.',ok:'Testes de comportamento, mocks só na borda.'}},
 {id:'caracterizacao',nome:'Caracterização em legado',curto:'Caracterização',
  main:Q('Refatorando legado sem rede. Onde as mudanças de comportamento aparecem?',['Unitários','Produção','Contrato'],1,'Sem rede.',
   {setup:{carac:false,refator:60,commits:10},rotulo:'sem rede',ate:P=>(P.c.escapou||0)>=1,tempo:16,resultado:P=>`${P.c.escapou||0} em produção.`}),
  nar:Q('O teste de caracterização afirma…',['O que o código deveria fazer','O que o código faz hoje','O que a história diz'],1,'Congela o atual.'),
  devil:Q('O legado tem um comportamento estranho. Corrijo junto com a refatoração?',['Sim, aproveita','Não: registre como suspeita, confirme com o negócio e corrija em mudança separada','Ignoro'],1,'Uma mudança por vez.'),
  explica:'<b>Caracterização</b> (Michael Feathers, <i>Working Effectively with Legacy Code</i>): capture a saída atual para muitas entradas (amostras anonimizadas + bordas), afirme exatamente isso, refatore. Comportamento estranho vira pergunta, não correção silenciosa.',
  reteste:Q('Approval/snapshot testing é…',['Uma forma de caracterização','TDD','Contrato'],0,'Congela a saída inteira.'),
  tarefa:{texto:'Com <b>60% dos commits refatorando legado</b>, faça os <b>últimos 8</b> sem bug em produção.',setup:{carac:false,refator:60,commits:10},restricao:c=>c.refator>=50,
   check:P=>{const w=last(P.w.commits,8);return w.length===8&&!w.includes('fail')},dica:'Antes de mexer, congele o que existe.',ok:'Refatoração com rede.'}},
 {id:'containers',nome:'Testcontainers',curto:'Containers',
  main:Q('Bugs de SQL com H2. O que acontece?',['Pegos na integração','Escapam para produção','Pegos no unitário'],1,'H2 não é o seu banco.',
   {setup:{tc:false,tipoBug:2,commits:10,e2e:1},rotulo:'H2',ate:P=>(P.c.escapou||0)>=1,tempo:12,resultado:P=>`${P.c.escapou||0} escaparam.`}),
  nar:Q('O que @ServiceConnection faz no Spring Boot?',['Cria o container','Liga a datasource da aplicação ao container automaticamente','Mocka o banco'],1,'Sem @DynamicPropertySource manual.'),
  devil:Q('Então todo teste deveria usar Testcontainers?',['Sim','Não: só onde a dependência é o que pode quebrar (adaptadores); a regra continua em unitário com fake','Só no CI'],1,'Container onde o risco está.'),
  explica:'<b>Testcontainers</b> sobe a dependência real (Postgres, Oracle Free, Kafka) em container descartável. Com Spring Boot 3.1+, <code>@ServiceConnection</code> liga a aplicação ao container. Use nos testes de adaptador; compartilhe o container entre classes para velocidade.',
  reteste:Q('Por que um container compartilhado (singleton) entre classes?',['Isolamento','Velocidade: subir banco por classe custa segundos','Obrigatório'],1,'Limpe dados entre testes.'),
  tarefa:{texto:'Bugs de SQL/mapeamento chegando. Faça os <b>últimos 8 commits</b> sem bug em produção, <b>sem aumentar os E2E acima de 2</b>.',setup:{tc:false,tipoBug:2,commits:10,e2e:1},restricao:c=>c.tipoBug===2&&c.e2e<=2,
   check:P=>{const w=last(P.w.commits,8);return w.length===8&&!w.includes('fail')},dica:'O teste de integração precisa do banco de verdade.',ok:'Mesmo banco no teste e em produção.'}},
 {id:'contrato',nome:'Testes de contrato',curto:'Contrato',
  main:Q('Mudanças de API sem contrato. Onde a quebra aparece?',['Build do provedor','Produção','Unitário do consumidor'],1,'Ninguém verificou o acordo.',
   {setup:{contrato:false,tipoBug:3,commits:10,e2e:1},rotulo:'sem contrato',ate:P=>(P.c.escapou||0)>=1,tempo:12,resultado:P=>`${P.c.escapou||0} quebra(s).`}),
  nar:Q('Em contrato dirigido pelo consumidor, quem escreve o contrato?',['O provedor','O consumidor (o que ele usa)','O QA'],1,'O que importa é o que o consumidor usa.'),
  devil:Q('Um E2E com os dois serviços não substitui o contrato?',['Substitui','Pega tarde, é lento e instável; contrato roda isolado no CI de cada lado e acusa antes do deploy','Só sem Docker'],1,'Contrato é o E2E barato de uma fronteira.'),
  explica:'<b>Contrato dirigido pelo consumidor</b> (Spring Cloud Contract, Pact): o consumidor publica o que espera; o provedor gera testes e verifica no CI dele; o consumidor testa contra o stub gerado. Quebra de campo vira falha de build do provedor.',
  reteste:Q('O provedor renomeou um campo que nenhum consumidor usa. O contrato…',['Quebra','Não quebra: só o que o consumidor declarou é verificado','Sempre quebra'],1,'Liberdade para evoluir o resto.'),
  tarefa:{texto:'Mudanças de API chegando. Faça os <b>últimos 8 commits</b> sem quebra em produção, <b>com no máximo 2 de peso em E2E</b>.',setup:{contrato:false,tipoBug:3,commits:10,e2e:1},restricao:c=>c.tipoBug===3&&c.e2e<=2,
   check:P=>{const w=last(P.w.commits,8);return w.length===8&&!w.includes('fail')},dica:'O acordo entre os serviços precisa ser verificado no build.',ok:'Quebra de API pega antes do deploy.'}}],

diagnostico:[
 Q('Qual camada deve ter mais testes na pirâmide?',['E2E','Integração','Unitários','Manuais','Não sei'],2,'',{skill:'piramide'}),
 Q('Repositório em memória com HashMap usado no teste é um…',['Mock','Stub','Fake','Spy','Não sei'],2,'',{skill:'dubles'}),
 Q('Antes de refatorar código legado sem testes, você…',['Reescreve','Cria testes de caracterização','Desliga o CI','Pede E2E','Não sei'],1,'',{skill:'caracterizacao'}),
 Q('Por que não testar o repositório JPA com H2?',['É lento','Não é o banco de produção: SQL e tipos diferem','Não roda no CI','É pago','Não sei'],1,'',{skill:'containers'}),
 Q('Quem escreve o contrato num contrato dirigido pelo consumidor?',['Provedor','Consumidor','QA','Ninguém','Não sei'],1,'',{skill:'contrato'})],

final:{pergunta:Q('Sorvete invertido, mock de tudo, sem caracterização, H2 e sem contrato, com bugs chegando à produção. O que você faz <b>primeiro</b>?',['Mais E2E','Rede para o que está escapando (caracterização, containers, contrato), depois reequilibrar a pirâmide','Aumentar cobertura','Desligar os instáveis'],1,'Primeiro pare o sangramento onde escapa; depois velocidade e confiabilidade.',
  {setup:{unit:1,integ:1,e2e:8,flaky:10,tdd:false,mockTudo:true,carac:false,tc:false,contrato:false,refator:30},rotulo:'suíte em pane',tempo:4}),
 tarefa:{texto:'Com <b>10% de instabilidade</b> e <b>30% de refatoração</b>: <b>últimos 10 commits azuis</b> e <b>pipeline ≤ 16 min</b>.',
  setup:{unit:1,integ:1,e2e:8,flaky:10,tdd:false,mockTudo:true,carac:false,tc:false,contrato:false,refator:30,commits:10,tipoBug:0},restricao:c=>c.flaky>=10&&c.refator>=30&&c.tipoBug===0,
  check:P=>{const w=last(P.w.commits,10);return w.length===10&&w.every(x=>x==='ok')&&tempo(P.cfg)<=16},
  dica:'Pirâmide, fakes, caracterização, Testcontainers e contrato.',ok:'Rápido, confiável e pegando no lugar certo.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários construídos para estudo; não são casos reais documentados.',itens:[
  ['Case 1 · Regra nova com TDD','<p><b>Contexto.</b> Limite de prazo por idade (regra pública hipotética). <b>Solução.</b> Lista de exemplos com o PO vira testes parametrizados (<code>@CsvSource</code>) antes do código; implementação mínima; refatoração para Value Object. <b>Resultado.</b> A especificação vira executável. <b>Aprendizado.</b> TDD rende mais em regra com bordas.</p>'],
  ['Case 2 · Legado sem testes, com refatoração pedida','<p><b>Contexto.</b> Serviço legado em uso, regras espalhadas, nenhum teste. <b>Restrições.</b> Sem parar entregas; dados de produção são sensíveis. <b>Solução.</b> (1) Capturar entradas reais <b>anonimizadas</b> e saídas atuais → caracterização; (2) listar comportamentos estranhos como suspeitas para o negócio; (3) refatorar em passos pequenos com a rede; (4) só depois corrigir o que o negócio confirmar como bug. <b>Alternativa.</b> Reescrever com testes novos (perde regra implícita). <b>Aprendizado.</b> Primeiro congelar, depois mudar.</p>'],
  ['Case 3 · Pipeline de 45 minutos','<p><b>Contexto.</b> 300 E2E, 12% instáveis, time reexecutando até passar. <b>Objetivo.</b> < 15 min e confiança no vermelho. <b>Solução.</b> Mapear o que cada E2E pega; mover regra para unitários, persistência para Testcontainers, fronteiras para contrato; manter ~20 E2E de jornada; quarentena com dono para instáveis; paralelizar. <b>Trade-off.</b> Semanas de investimento; em troca, feedback 3x mais rápido. <b>Aprendizado.</b> Instabilidade é dívida com juros: corrói a confiança na suíte toda.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e antipadrões',blocos:[{tipo:'acordeao',itens:[
  ['Sorvete invertido','Mais E2E que unitários: lento, instável, localiza mal.'],
  ['Teste da implementação','verify() em cada chamada interna; quebra em refatoração.'],
  ['@Disabled eterno','Teste instável desligado sem dono: a cobertura some em silêncio.'],
  ['Thread.sleep no teste','Causa nº 1 de instabilidade; use espera por condição (Awaitility).'],
  ['Cobertura como meta','100% de linhas sem asserção útil. Prefira mutation testing (PIT) em código crítico.'],
  ['Dado compartilhado','Testes dependentes de ordem ou de registros de outro teste.']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[{tipo:'tabela',titulo:'Tipos de teste',head:['Tipo','Pega','Velocidade','Confiabilidade','Ferramentas Java'],rows:[
  ['Unitário','Lógica','ms','Alta','JUnit 5, AssertJ, Mockito'],
  ['Integração (adaptador)','SQL, mapeamento, serialização','s','Alta com container','@DataJpaTest, Testcontainers, WireMock'],
  ['Contrato','Quebra de API entre serviços','s','Alta','Spring Cloud Contract, Pact'],
  ['E2E','Jornada inteira, configuração','min','Baixa a média','Selenium/Playwright, REST Assured'],
  ['Caracterização','Mudança de comportamento em legado','ms a s','Alta','@ParameterizedTest, ApprovalTests'],
  ['Mutation','Asserções fracas','min','Alta','PIT']]}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentos','Asserção · Isolamento · Determinismo · Arrange-Act-Assert'],
  ['Estratégia','Pirâmide/troféu · TDD · Caracterização · Flakiness e quarentena'],
  ['Técnicas','Dublês (stub, mock, fake) · Testcontainers · Contrato · Testes parametrizados'],
  ['Avançado','Mutation testing · Property-based (jqwik) · Testes de arquitetura (ArchUnit) · Evals para agentes de IA'],
  ['Próximos labs','Hexagonal (testes por camada) · SOLID (D e testabilidade) · SDD (critérios viram testes)']]},
 {tipo:'lista',titulo:'Referências',itens:['Kent Beck, <i>Test-Driven Development: By Example</i> (2002)','Michael Feathers, <i>Working Effectively with Legacy Code</i> (2004)','Gerard Meszaros, <i>xUnit Test Patterns</i> (2007)','Martin Fowler, “The Practical Test Pyramid” (Ham Vocke, 2018) e “Eradicating Non-Determinism in Tests” (2011)','Documentação Testcontainers for Java e Spring Boot (seção Testcontainers)','Spring Cloud Contract e Pact (pact.io)']}]
};
})();
