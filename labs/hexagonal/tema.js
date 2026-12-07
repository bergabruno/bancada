/* Tema: Arquitetura hexagonal (ports & adapters) — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const last=(w,n)=>(w||[]).slice(-n);
const tAvg=P=>P.s.tn?P.s.tt/P.s.tn:0;
const fmtS=v=>v<1?(v.toFixed(2).replace('.',',')+' s'):(v.toFixed(1).replace('.',',')+' s');

/* ---------- simulação do palco ---------- */
function decide(P,k,origem,why){P.win('dec',k);P.log('decisao',{k,origem,why})}
function proposta(P,origem){const c=P.cfg,s=P.s,acima=P.rand()<c.acima/100;P.count(origem==='rest'?'restN':'kafkaN');
 if(!c.regraNoDominio&&origem==='rest'&&acima){P.flash('rest','on');P.count('rej');decide(P,'ok','rest','controller recusou');return}
 P.send(origem,'portIn','ok',()=>P.send('portIn','dom',acima?'mid':'ok',()=>{
  if(c.regraNoDominio&&acima){P.count('rej');P.send('dom','portIn','blocked',()=>P.send('portIn',origem,'blocked'));decide(P,'ok',origem,'domínio recusou');return}
  const m1=c.portas?['dom','pMarg','http']:['dom','http'],m2=c.portas?['dom','pRepo','jpa']:['dom','jpa'];
  P.path(m1,'ok',()=>{if(!c.margemApi){P.count('indis');P.send('http',m1[m1.length-2],'mid');decide(P,'mid',origem,'API de margem fora: 503');return}
   P.path(m2,acima?'fail':'ok',()=>{if(!c.banco){P.count('indis');P.send('jpa',m2[m2.length-2],'mid');decide(P,'mid',origem,'banco fora: 503');return}
    if(acima){P.count('viol');P.flash('jpa','alert');decide(P,'fail',origem,'gravou acima da margem')}else{P.count('ok');decide(P,'ok',origem,'contrato gravado')}})})}))}
function teste(P){const c=P.cfg,s=P.s;
 const fim=(k,t)=>{s.tn++;s.tt+=t;P.win('testes',k);P.count(k==='ok'?'tOk':k==='mid'?'tSlow':'tFail');P.log('teste',{k,t})};
 P.send('teste','portIn','ok',()=>P.send('portIn','dom','ok',()=>{
  if(c.portas&&c.testeFake){P.send('dom','pRepo','ok',()=>{P.flash('pRepo','on');fim('ok',.02)});return}
  const p=c.portas?['dom','pRepo','jpa']:['dom','jpa'];P.path(p,c.banco?'mid':'fail',()=>fim(c.banco?'mid':'fail',c.banco?6:30))}))}
function commit(P){const c=P.cfg,s=P.s,proib=P.rand()<c.proib/100;P.count('commitN');
 P.send('teste','ci',proib?'mid':'ok',()=>{
  if(proib&&c.archunit){P.flash('ci','alert');P.count('barr');s.streak++;P.log('commit',{barrado:true});return}
  if(proib){s.acop++;s.streak=0;P.count('acop');P.send('ci','dom','fail');P.log('commit',{acoplou:true});return}
  s.streak++;P.send('ci','dom','ok');P.log('commit',{ok:true})})}
function troca(P){const c=P.cfg,s=P.s;s.trocou=true;s.tocDom=(c.portas?0:6)+s.acop;s.tocAd=1;s.reg=Math.ceil(s.tocDom/3);
 P.flash('jpa',s.tocDom?'alert':'on');if(s.tocDom)P.flash('dom','alert');P.log('troca',{tocDom:s.tocDom})}

const palco={
 nodes:[
  {id:'rest',label:'REST',x:.1,y:.16},{id:'kafka',label:'Kafka',x:.1,y:.5},{id:'teste',label:'CI/Testes',x:.1,y:.84},
  {id:'portIn',label:'Porta in',x:.36,y:.5},{id:'ci',label:'ArchUnit',x:.36,y:.84},
  {id:'pMarg',label:'MargemPort',x:.62,y:.16},{id:'dom',label:'Domínio',x:.62,y:.5},{id:'pRepo',label:'SalvarPort',x:.62,y:.84},
  {id:'http',label:'API margem',x:.88,y:.16},{id:'jpa',label:'JPA/Banco',x:.88,y:.84}],
 edges:[{from:'rest',to:'portIn'},{from:'kafka',to:'portIn'},{from:'teste',to:'portIn'},{from:'portIn',to:'dom'},
  {from:'dom',to:'pMarg',show:c=>c.portas},{from:'pMarg',to:'http'},{from:'dom',to:'pRepo',show:c=>c.portas},{from:'pRepo',to:'jpa'},
  {from:'dom',to:'http',dash:true,show:c=>!c.portas},{from:'dom',to:'jpa',dash:true,show:c=>!c.portas},
  {from:'teste',to:'ci'},{from:'ci',to:'dom',dash:true}],
 defaults:{rest:4,kafka:3,acima:25,testes:4,commits:3,proib:20,portas:true,regraNoDominio:true,testeFake:true,archunit:true,banco:true,margemApi:true,troca:false},
 controls:[
  {type:'range',key:'rest',label:'Propostas REST/min',min:0,max:12},
  {type:'range',key:'kafka',label:'Eventos Kafka/min',min:0,max:12},
  {type:'range',key:'acima',label:'Propostas acima da margem',min:0,max:80,step:5,fmt:v=>v+'%'},
  {type:'range',key:'testes',label:'Testes/min',min:0,max:12},
  {type:'range',key:'commits',label:'Commits/min',min:0,max:12},
  {type:'range',key:'proib',label:'Commits com import proibido',min:0,max:80,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'portas',label:'Dependências',onTxt:'domínio → portas',offTxt:'domínio → JPA/Feign'},
  {type:'toggle',key:'regraNoDominio',label:'Regra da margem',onTxt:'no domínio',offTxt:'no controller REST'},
  {type:'toggle',key:'testeFake',label:'Testes do domínio',onTxt:'fakes em memória',offTxt:'Spring + banco'},
  {type:'toggle',key:'archunit',label:'ArchUnit no CI'},
  {type:'toggle',key:'banco',label:'Banco'},
  {type:'toggle',key:'margemApi',label:'API de margem'},
  {type:'toggle',key:'troca',label:'Trocar Oracle → Postgres',onTxt:'trocar agora',offTxt:'não'}],
 presets:[
  {label:'Hexágono saudável',cfg:{}},
  {label:'Derrubar o banco',cfg:{banco:false}},
  {label:'Derrubar a API de margem',cfg:{margemApi:false}},
  {label:'Regra no controller + Kafka',cfg:{regraNoDominio:false,kafka:8,acima:40}},
  {label:'Domínio acoplado ao JPA',cfg:{portas:false,testeFake:true}},
  {label:'Sem ArchUnit',cfg:{archunit:false,commits:8,proib:40}}],
 counters:[
  {key:'ok',label:'Contratos'},
  {key:'rej',label:'Recusados (regra)'},
  {key:'viol',label:'Acima da margem',tone:'fail'},
  {key:'tC',label:'Testes',get:P=>((P.c.tOk||0)+(P.c.tSlow||0))+' ok · '+(P.c.tFail||0)+' falhos',dep:['tOk','tSlow','tFail']},
  {key:'tM',label:'Tempo/teste',get:P=>P.s.tn?fmtS(tAvg(P)):'—',dep:['tOk','tSlow','tFail']},
  {key:'acC',label:'Acoplamentos',get:P=>(P.c.acop||0)+' entraram · '+(P.c.barr||0)+' barrados',dep:['acop','barr'],tone:'fail'}],
 windows:[{key:'dec',label:'Últimas decisões',size:10},{key:'testes',label:'Últimos testes',size:8}],
 legend:[['ok','correto (gravou ou recusou certo) · teste rápido'],['mid','503 de infraestrutura · teste lento'],['fail','regra violada · teste falhou · acoplamento'],['mute','recusado pela regra']],
 configNome:'pacotes + application.yml (simulação)',
 init(P){return {tn:0,tt:0,acop:0,streak:0,trocou:false,tocDom:0,tocAd:0,reg:0}},
 tick(P){const c=P.cfg,s=P.s;
  if(c.rest>0)P.every('rest',12/c.rest,()=>proposta(P,'rest'));if(c.kafka>0)P.every('kafka',12/c.kafka,()=>proposta(P,'kafka'));
  if(c.testes>0)P.every('tst',12/c.testes,()=>teste(P));if(c.commits>0)P.every('cmt',12/c.commits,()=>commit(P));
  if(c.troca&&!s.trocou)troca(P)},
 paint(P){const c=P.cfg,s=P.s;
  P.node('rest',{st:c.rest>0?'on':'off',sub:c.regraNoDominio?c.rest+'/min':'tem regra!'});
  P.node('kafka',{st:c.kafka>0?(c.regraNoDominio?'on':'alert'):'off',sub:c.regraNoDominio?c.kafka+'/min':'sem regra'});
  P.node('teste',{st:c.testes>0?'on':'off',sub:s.tn?fmtS(tAvg(P))+'/teste':'—'});
  P.node('portIn',{st:'on',sub:'use case'});
  P.node('dom',{st:(!c.portas||s.acop)?'alert':'on',sub:!c.portas?'importa JPA':s.acop?s.acop+' import(s) ruins':c.regraNoDominio?'regra da margem':'anêmico'});
  P.node('pMarg',{st:c.portas?'on':'off',sub:c.portas?'interface':'ignorada'});
  P.node('pRepo',{st:c.portas?'on':'off',sub:c.portas?(c.testeFake?'fake nos testes':'interface'):'ignorada'});
  P.node('http',{st:c.margemApi?'idle':'off',sub:c.margemApi?'Feign':'fora (503)'});
  P.node('jpa',{st:!c.banco?'off':s.trocou?(s.tocDom?'alert':'on'):'idle',sub:!c.banco?'fora':s.trocou?'Postgres':'Oracle'});
  P.node('ci',{st:c.archunit?'on':'off',sub:c.archunit?(P.c.barr||0)+' barrados':'desligado'})},
 configText(c){return [
  '# estrutura de pacotes + application.yml — simulação didática',
  'br.exemplo.consignado',
  '  domain/        # Proposta, MargemConsignavel, regras',
  '  application/port/in   # ContratarConsignadoUseCase',
  '  application/port/out  # MargemPort, SalvarPropostaPort',
  '  adapter/in/web, adapter/in/kafka, adapter/out/*',
  'dominio_depende_de: '+(c.portas?'portas (interfaces próprias)':'JpaRepository + FeignClient  # acoplado'),
  'regra_margem_em: '+(c.regraNoDominio?'domain.MargemConsignavel':'adapter.in.web.PropostaController  # só REST'),
  'testes_dominio: '+(c.testeFake?'fakes em memória (JUnit puro)':'@SpringBootTest + banco'),
  'archunit_no_ci: '+c.archunit,
  'spring.datasource.url: '+(c.troca?'jdbc:postgresql://db/consig':'jdbc:oracle:thin:@db:1521/CONSIG'),
  'banco_disponivel: '+c.banco,
  'margem.api.disponivel: '+c.margemApi,
  '# carga (simulação)',
  'propostas_rest_por_min: '+c.rest,
  'eventos_kafka_por_min: '+c.kafka,
  'acima_da_margem: '+c.acima+'%',
  'testes_por_min: '+c.testes,
  'commits_por_min: '+c.commits+'   # '+c.proib+'% com import proibido'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`<b>${P.c.ok||0}</b> contrato(s) gravado(s) e <b>${P.c.rej||0}</b> recusado(s) pela regra.`);
  if(P.c.viol)t.push(`<b>${P.c.viol}</b> proposta(s) acima da margem foram gravadas: a regra mora no controller REST e o listener Kafka entra pela mesma porta sem passar por ela.`);
  if(P.c.indis)t.push(`<b>${P.c.indis}</b> resposta(s) 503 por infraestrutura fora; o domínio não muda por isso.`);
  if(s.tn)t.push(`Testes: média de <b>${fmtS(tAvg(P))}</b> por teste${P.c.tFail?`, <b>${P.c.tFail}</b> falharam por causa do banco, não da regra`:''}.`);
  if(!c.portas)t.push('O domínio importa JPA e Feign: não dá para usar fake nem trocar o banco sem mexer na regra.');
  if(s.acop)t.push(`<b>${s.acop}</b> import(s) de infraestrutura entraram no domínio${c.archunit?'':' porque o ArchUnit está desligado'}.`);
  if(s.trocou)t.push(s.tocDom?`A troca de banco tocou <b>${s.tocDom}</b> arquivo(s) do domínio (risco de ~${s.reg} regressão(ões)).`:'A troca de banco tocou <b>só o adaptador JPA</b> e a configuração: zero arquivos do domínio.');
  return t.join(' ')}
};

/* ---------- código de referência (hipotético, regra pública) ---------- */
const C_DOM=`package br.exemplo.consignado.domain;

// Domínio: Java puro. Nenhum import de Spring, JPA ou Feign.
public record Proposta(Cpf cpf, Dinheiro parcela, int prazoMeses) {}

public final class MargemConsignavel {
  // Exemplo com regra pública: empréstimo pessoal do INSS limitado
  // a 35% do benefício (Lei 14.431/2022). Confira a vigência antes de usar.
  private static final Percentual LIMITE = Percentual.de(35);

  public Decisao avaliar(Proposta p, Dinheiro beneficio, Dinheiro comprometido) {
    Dinheiro disponivel = LIMITE.de(beneficio).menos(comprometido);
+   if (p.parcela().maiorQue(disponivel)) return Decisao.recusada("ACIMA_DA_MARGEM");
    return Decisao.aprovada(disponivel.menos(p.parcela()));
  }
}`;
const C_PORTS=`package br.exemplo.consignado.application.port;

// Porta de ENTRADA: o que o hexágono oferece (driving port)
public interface ContratarConsignadoUseCase {
  Decisao executar(ContratarCommand cmd);
}

// Portas de SAÍDA: o que o hexágono precisa (driven ports).
// Quem define a interface é o lado de dentro, com nomes do negócio.
public interface MargemPort {
  SituacaoMargem consultar(Cpf cpf);        // não "FeignResponse"
}
public interface SalvarPropostaPort {
  void salvar(Proposta p, Decisao d);       // não "JpaRepository<...>"
}`;
const C_SVC=`package br.exemplo.consignado.application;

// Caso de uso: orquestra, não decide regra. Sem @Service:
// o Spring só aparece na configuração.
public class ContratarConsignadoService implements ContratarConsignadoUseCase {
  private final MargemPort margem;
  private final SalvarPropostaPort salvar;
  private final MargemConsignavel regra = new MargemConsignavel();

  public Decisao executar(ContratarCommand cmd) {
+   SituacaoMargem s = margem.consultar(cmd.cpf());
+   Decisao d = regra.avaliar(cmd.proposta(), s.beneficio(), s.comprometido());
+   if (d.aprovada()) salvar.salvar(cmd.proposta(), d);
    return d;
  }
}

@Configuration
class ConsignadoConfig {           // a "tomada" do Spring fica fora do domínio
  @Bean ContratarConsignadoUseCase contratar(MargemPort m, SalvarPropostaPort s) {
    return new ContratarConsignadoService(m, s);
  }
}`;
const C_IN=`package br.exemplo.consignado.adapter.in.web;

@RestController @RequestMapping("/propostas")
class PropostaController {                  // adaptador de ENTRADA (driving)
  private final ContratarConsignadoUseCase contratar;

  @PostMapping
  ResponseEntity<DecisaoDto> criar(@Valid @RequestBody PropostaRequest req) {
→   Decisao d = contratar.executar(req.toCommand());   // traduz HTTP → comando
←   return ResponseEntity.ok(DecisaoDto.de(d));         // traduz decisão → HTTP
  }
}

@Component
class PropostaListener {                    // outro adaptador de entrada, mesma porta
  @KafkaListener(topics = "propostas")
  void on(PropostaEvent e) { contratar.executar(e.toCommand()); }
}`;
const C_OUT=`package br.exemplo.consignado.adapter.out.persistence;

@Component
class PropostaJpaAdapter implements SalvarPropostaPort {   // adaptador de SAÍDA
  private final PropostaJpaRepository repo;                // Spring Data, só aqui

  public void salvar(Proposta p, Decisao d) {
~   repo.save(PropostaEntity.de(p, d));    // mapeia domínio → @Entity
  }
}

@Component
class MargemFeignAdapter implements MargemPort {
  private final MargemClient client;       // @FeignClient, só aqui
  public SituacaoMargem consultar(Cpf cpf) {
    try { return client.buscar(cpf.valor()).toDomain(); }
~   catch (FeignException e) { throw new MargemIndisponivel(e); } // exceção do domínio
  }
}`;
const C_TEST=`// 1) Domínio + caso de uso: JUnit puro, fakes, milissegundos
class ContratarConsignadoServiceTest {
  FakeMargem margem = new FakeMargem().comBeneficio("3000.00").comComprometido("900.00");
  FakeSalvarProposta salvar = new FakeSalvarProposta();
  ContratarConsignadoUseCase uc = new ContratarConsignadoService(margem, salvar);

  @Test void recusaParcelaAcimaDaMargem() {
+   Decisao d = uc.executar(comando(parcela("200.00")));   // disponível: 1050 - 900 = 150
    assertThat(d.motivo()).isEqualTo("ACIMA_DA_MARGEM");
    assertThat(salvar.gravadas()).isEmpty();
  }
}

// 2) Adaptador de saída: banco real (Testcontainers) só para o mapeamento
@DataJpaTest @Testcontainers class PropostaJpaAdapterIT { ... }

// 3) Adaptador de entrada: só HTTP ↔ comando
@WebMvcTest(PropostaController.class) class PropostaControllerTest { @MockitoBean ContratarConsignadoUseCase uc; ... }

// 4) Guarda da arquitetura (ArchUnit)
@ArchTest static final ArchRule dominioIsolado = noClasses()
  .that().resideInAPackage("..domain..")
+ .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "jakarta.persistence..", "feign..", "..adapter..");`;

const CONCEPTS=[
 ['Hexágono (aplicação)','O lado de dentro: domínio + casos de uso. Não sabe se foi chamado por HTTP, Kafka, teste ou batch, nem onde os dados ficam.','Alistair Cockburn propôs o padrão (texto de 2005) para que a aplicação possa ser dirigida igualmente por usuários, programas, testes automatizados ou scripts, e desenvolvida e testada isolada de dispositivos e bancos. O hexágono é só desenho: o número de lados não importa.','Um console de videogame: o jogo não sabe se o controle é com fio, sem fio ou um robô de testes.'],
 ['Porta de entrada (driving)','Interface que diz o que a aplicação oferece: um caso de uso como <code>ContratarConsignadoUseCase</code>.','Quem chama (controller, listener, teste) depende da porta. Uma porta, vários adaptadores: REST e Kafka chegam ao mesmo lugar, logo à mesma regra.','O balcão de atendimento: cliente presencial, telefone e app entram pelo mesmo protocolo.'],
 ['Porta de saída (driven)','Interface que diz o que a aplicação precisa do mundo: <code>MargemPort</code>, <code>SalvarPropostaPort</code>.','Quem define é o lado de dentro, com vocabulário do negócio. O adaptador implementa. Isso é inversão de dependência (o D do SOLID) aplicada à fronteira.','A tomada na parede tem o formato da casa; cada aparelho traz seu plugue.'],
 ['Adaptador','Código que traduz entre o mundo e uma porta: controller, listener, cliente Feign, repositório JPA.','Adaptador traduz, não decide. Regra de negócio dentro de adaptador é o vazamento mais comum: só um caminho de entrada a aplica.','O tradutor da reunião: não muda o que foi dito, só o idioma.'],
 ['Regra de dependência','Dependências de código apontam para dentro: adaptadores → portas/aplicação → domínio. Nunca o contrário.','O fluxo em tempo de execução vai e volta (domínio chama banco via porta), mas o <code>import</code> só aponta para dentro. Sem isso, trocar banco ou framework mexe na regra.','O projeto elétrico da casa não depende da marca da geladeira.'],
 ['Composition root','O único lugar que conhece todos: a configuração Spring que liga adaptadores às portas (<code>@Configuration</code>/<code>@Bean</code>).','Manter <code>@Service</code> e <code>@Transactional</code> fora do domínio é escolha: muitos times aceitam anotações Spring na camada de aplicação por pragmatismo. O que não pode é o domínio depender de detalhes de infraestrutura.','O quadro de distribuição: é ali que cada fio encontra seu disjuntor.']];

window.TEMA={
id:'hexagonal',titulo:'Arquitetura hexagonal (ports & adapters)',curto:'Hexagonal',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring no dia a dia). Exemplo hipotético de consignado com regra pública (margem do INSS); nada de regra interna de banco.',
palco,
inicio:{titulo:'A regra no centro; HTTP, Kafka, banco e testes na borda',
 lead:'Arquitetura hexagonal (ports & adapters) separa a aplicação em um lado de dentro (domínio e casos de uso) e um lado de fora (web, mensageria, banco, APIs). Eles conversam só por portas, interfaces definidas pelo lado de dentro, e adaptadores fazem a tradução.',
 pontos:[['Por que existe','Regra de negócio espalhada em controller, entidade JPA e listener. Cada canal novo copia a regra; cada troca de banco mexe nela; todo teste sobe Spring e banco.'],
  ['Que problema resolve','A regra vive em um lugar, é testada em milissegundos sem infraestrutura, e a infraestrutura pode ser trocada sem tocar nela.'],
  ['A regra de ouro','Dependências apontam para dentro. O domínio não importa Spring, JPA nem Feign; quem implementa as portas são os adaptadores.'],
  ['Quando não vale','CRUD fino sem regra, protótipo descartável, serviço que é só um proxy. Aí as portas viram cerimônia: interface, mapper e DTO sem ganho.']]},
labIntro:'Mexa nos controles (aba Controles). Tokens azuis são decisões corretas, violetas são 503 de infraestrutura ou testes lentos, vermelhos são regra violada, teste quebrado ou acoplamento. Ligue “Trocar Oracle → Postgres” para ver quantos arquivos do domínio a troca toca.',

context:[
 {titulo:'O legado: regra no controller',cfg:{portas:false,regraNoDominio:false,testeFake:false,archunit:false,kafka:0,rest:6,acima:30},
  texto:'Um serviço hipotético de consignado nasceu com a regra da margem dentro do <code>PropostaController</code> e o domínio chamando <code>JpaRepository</code> e o cliente Feign direto. Só existe a entrada REST e “funciona”.',olhe:'as setas tracejadas: o domínio pula as portas e fala direto com JPA e com a API.',foco:['rest','dom']},
 {titulo:'Chega o canal Kafka',cfg:{portas:false,regraNoDominio:false,testeFake:false,archunit:false,kafka:8,rest:4,acima:40},
  texto:'Um parceiro passa a mandar propostas por evento. O listener chama o mesmo serviço, mas a regra estava no controller: propostas acima da margem entram.',olhe:'tokens vermelhos chegando ao banco e o contador “Acima da margem”.',foco:['kafka','jpa']},
 {titulo:'A regra vai para o domínio',cfg:{portas:false,regraNoDominio:true,testeFake:false,archunit:false,kafka:8,rest:4,acima:40},
  texto:'A regra sai do adaptador e vira <code>MargemConsignavel</code> no domínio. REST e Kafka entram pela mesma porta, então os dois são recusados igual.',olhe:'tokens vazios voltando do Domínio: recusa correta para os dois canais.',foco:['portIn','dom']},
 {titulo:'Os testes ainda dependem do banco',cfg:{portas:false,regraNoDominio:true,testeFake:true,archunit:false,banco:false,testes:8,kafka:2,rest:2},
  texto:'O banco de homologação caiu. Os testes do domínio quebram, mesmo com a regra certa: o domínio importa JPA, então não há onde plugar um fake.',olhe:'a janela “Últimos testes” vermelha e o tempo por teste.',foco:['teste','dom','jpa']},
 {titulo:'Portas de saída e fakes',cfg:{portas:true,regraNoDominio:true,testeFake:true,archunit:false,banco:false,testes:8,kafka:2,rest:2},
  texto:'O domínio passa a depender de <code>MargemPort</code> e <code>SalvarPropostaPort</code>. Nos testes, um fake em memória implementa a porta: o banco pode estar fora.',olhe:'tokens de teste parando na porta (o fake) e o tempo caindo para centésimos.',foco:['pMarg','pRepo','teste']},
 {titulo:'ArchUnit guarda a fronteira',cfg:{archunit:true,commits:8,proib:40},
  texto:'Sem guarda, alguém importa <code>jakarta.persistence</code> no domínio numa sexta-feira. Com ArchUnit no CI, o commit é barrado antes do merge.',olhe:'o contador “barrados” subindo no ArchUnit e o domínio continuando azul.',foco:['ci','dom']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um estilo de arquitetura em que a aplicação (domínio + casos de uso) fica no centro e todo o resto (HTTP, mensageria, banco, APIs, testes) se liga a ela por <b>portas</b> (interfaces) e <b>adaptadores</b> (implementações).</p>'],
  ['De onde veio','<p>Alistair Cockburn descreveu o padrão em 2005 como <i>Ports and Adapters</i>. Onion Architecture (Jeffrey Palermo, 2008) e Clean Architecture (Robert C. Martin, 2012) são variações com a mesma ideia central: regra no centro, dependências para dentro.</p>'],
  ['Onde se usa','<p>Serviços com regra de negócio relevante e mais de um canal ou integração: crédito, pagamentos, seguros, logística. Combina bem com DDD (o domínio no centro) e com microsserviços que precisam trocar integrações.</p>'],
  ['Estrutura de pacotes típica (Spring)','<pre>br.exemplo.consignado\n├── domain/                  # Java puro: entidades, value objects, regras\n├── application/\n│   ├── port/in/             # casos de uso (interfaces)\n│   ├── port/out/            # o que a aplicação precisa\n│   └── service/             # implementação dos casos de uso\n├── adapter/\n│   ├── in/web/  in/kafka/   # controllers, listeners\n│   └── out/persistence/  out/margem/   # JPA, Feign\n└── config/                  # @Configuration: liga tudo</pre><p class="muted">Alternativa: um módulo Maven para domain+application sem dependência de Spring. O compilador vira a guarda.</p>'],
  ['Trilha de 30 min por dia (7 dias)','<ol><li>Contexto: as seis cenas.</li><li>Passos: uma proposta pelo hexágono.</li><li>Passos: as peças em Java/Spring.</li><li>Lab: derrube banco e API, troque o banco.</li><li>Cenários: aposte em todos.</li><li>Biblioteca: cases e comparações.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONCEPTS.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Porta × adaptador','Porta é a interface (contrato, do lado de dentro). Adaptador é a classe que implementa ou chama a porta (do lado de fora).'],
  ['Entrada × saída','Entrada (driving): alguém de fora aciona a aplicação. Saída (driven): a aplicação aciona algo de fora. O controller é adaptador de entrada; o repositório JPA, de saída.'],
  ['Fluxo × dependência','Em execução, o domínio “chama” o banco. No código, o domínio só conhece a interface; o <code>import</code> aponta para dentro.'],
  ['Entidade de domínio × @Entity','<code>@Entity</code> é modelo de persistência, do adaptador. Usar a mesma classe nos dois economiza mapeamento e acopla a regra ao esquema do banco.'],
  ['Hexagonal × camadas','Camadas empilham (web → serviço → repositório) e o serviço costuma depender do repositório concreto. No hexagonal o centro não depende de nenhuma borda.'],
  ['Hexagonal × microsserviços','Hexagonal organiza o interior de um serviço. Microsserviços dividem o sistema. Um monólito pode ser hexagonal; um microsserviço pode ser bagunçado.']]}],

passosCfg:{rest:3,kafka:2,testes:3,commits:2},
passos:[
 {titulo:'Uma proposta pelo hexágono',intro:'Requisição REST de uma proposta de consignado (hipotética). Em cada passo: quem chama, quem recebe e o que trafega.',passos:[
  {t:'1. HTTP chega no adaptador de entrada',d:'O <code>PropostaController</code> recebe JSON, valida formato (<code>@Valid</code>) e traduz para um <code>ContratarCommand</code>. Validação de formato é do adaptador; regra de negócio, não.',code:C_IN,hl:'auto',foco:['rest'],caminho:['rest','portIn']},
  {t:'2. A porta de entrada',d:'O controller conhece só a interface <code>ContratarConsignadoUseCase</code>. Kafka, batch e testes usam a mesma porta.',code:C_PORTS,hl:[3,4,5],foco:['portIn'],caminho:['rest','portIn']},
  {t:'3. O caso de uso orquestra',d:'Consulta a margem pela porta de saída, pede a decisão ao domínio e grava se aprovado. Ele não sabe que existe Feign nem Oracle.',code:C_SVC,hl:'auto',foco:['portIn','dom'],caminho:['portIn','dom']},
  {t:'4. Porta de saída: margem',d:'<code>MargemPort.consultar(cpf)</code>. O adaptador Feign chama a API e converte a resposta e as exceções para o vocabulário do domínio.',code:C_OUT,hl:[14,15,16,17],foco:['pMarg','http'],caminho:['dom','pMarg','http']},
  {t:'5. O domínio decide',d:'<code>MargemConsignavel.avaliar</code>: Java puro, determinístico, testável em milissegundos.',code:C_DOM,hl:'auto',foco:['dom'],estado:['proposta sem decisão','Decisao.aprovada ou recusada("ACIMA_DA_MARGEM")']},
  {t:'6. Porta de saída: gravar',d:'Se aprovada, <code>SalvarPropostaPort.salvar</code>. O adaptador JPA mapeia para <code>@Entity</code>. Trocar Oracle por Postgres mexe só aqui e na configuração.',code:C_OUT,hl:'auto',foco:['pRepo','jpa'],caminho:['dom','pRepo','jpa']},
  {t:'7. Volta pelo mesmo caminho',d:'A decisão volta ao controller, que traduz para HTTP (200 com motivo, ou 422 se o time preferir). <code>MargemIndisponivel</code> vira 503 no <code>@ControllerAdvice</code>, que também é adaptador.',foco:['rest','portIn'],caminho:['dom','portIn','rest']}]},
 {titulo:'Testes por camada',intro:'Cada anel tem seu tipo de teste. A maior parte fica no centro, onde é barato.',passos:[
  {t:'Domínio e caso de uso com fakes',d:'Fakes implementam as portas em memória. Sem Spring, sem banco: centenas de testes em segundos.',code:C_TEST,hl:[0,1,2,3,4,5,6,7,8,9,10,11],foco:['teste','dom','pRepo'],caminho:['teste','portIn','dom','pRepo']},
  {t:'Adaptador de saída com banco real',d:'O que pode quebrar no adaptador JPA é mapeamento, query e transação: teste com <code>@DataJpaTest</code> + Testcontainers, poucos e focados.',code:C_TEST,hl:[13,14],foco:['pRepo','jpa'],caminho:['pRepo','jpa'],tipo:'mid'},
  {t:'Adaptador de entrada isolado',d:'<code>@WebMvcTest</code> com o caso de uso mockado: confere JSON, status HTTP e validação. (<code>@MockitoBean</code> substitui o antigo <code>@MockBean</code> desde o Spring Boot 3.4.)',code:C_TEST,hl:[16,17],foco:['rest','portIn']},
  {t:'Guarda da arquitetura',d:'ArchUnit transforma a regra de dependência em teste. Também existe <code>Architectures.onionArchitecture()</code> pronto, com domínio, aplicação e adaptadores.',code:C_TEST,hl:'auto',foco:['ci','dom'],caminho:['teste','ci','dom'],gate:'commit com import proibido no domínio falha o build'}]}],

cenarios:[
 Q('A regra da margem está no controller REST. Um parceiro passa a mandar propostas pelo Kafka, 40% acima da margem. O que acontece?',['O listener herda a validação do controller','Propostas acima da margem são gravadas pelo caminho do Kafka','O Kafka rejeita mensagens inválidas sozinho','O banco recusa por constraint'],1,
  'A regra estava num adaptador de entrada. Outro adaptador entra pela mesma porta e não passa por ela. Regra de negócio pertence ao domínio, para valer em qualquer canal.',
  {titulo:'Regra no controller',situacao:'Regra no PropostaController; eventos Kafka entrando.',skill:'adaptadores',antes:{rest:4,kafka:0},setup:{regraNoDominio:false,kafka:8,rest:3,acima:40,testes:0,commits:0},rotulo:'chegou o Kafka',
   ate:P=>(P.c.viol||0)>=3,tempo:14,resultado:P=>`${P.c.viol||0} proposta(s) acima da margem gravadas; ${P.c.rej||0} recusadas (só as do REST).`,
   erros:['Copiar a validação para o listener: duas cópias da regra divergem na próxima mudança.','Confiar em constraint de banco para regra de negócio que depende de dados externos (benefício, comprometido).']}),
 Q('Banco de homologação fora. Portas existem, mas os testes do domínio sobem Spring + banco. E a suíte?',['Passa: o domínio está isolado','Falha, mesmo com a regra certa','Fica só mais lenta','Pula os testes'],1,
  'Ter portas permite fakes; não obriga. Teste de regra que sobe banco falha por motivo que não é regra (flaky) e demora segundos.',
  {titulo:'Banco fora, testes acoplados',situacao:'Portas ligadas, testes do domínio com @SpringBootTest + banco, banco caído.',skill:'testes',setup:{testeFake:false,banco:false,testes:10,rest:1,kafka:0,commits:0},rotulo:'banco fora',
   ate:P=>(P.c.tFail||0)>=4,tempo:10,resultado:P=>`${P.c.tFail||0} teste(s) falharam e nenhum tinha erro de regra.`,
   erros:['Achar que @SpringBootTest é “mais completo” e por isso melhor para regra.','Marcar o teste como @Disabled em vez de trocar a dependência por fake.']}),
 Q('O domínio importa JpaRepository direto. O time troca Oracle por Postgres. Quantos arquivos do domínio mudam?',['Zero: é só trocar o driver','Só a configuração','Vários: o domínio conhece entidades, queries e tipos do JPA','Um adaptador'],2,
  'Com o domínio acoplado, mudança de infraestrutura vira mudança de regra, com risco de regressão. Com portas, muda o adaptador e a configuração.',
  {titulo:'Trocar o banco, acoplado',situacao:'Domínio importa JPA; o time liga a troca de banco.',skill:'dependencia',setup:{portas:false,troca:true,commits:0,rest:2,kafka:0,testes:0},rotulo:'troca de banco',
   ate:P=>P.s.trocou,tempo:4,resultado:P=>`A troca tocou ${P.s.tocDom} arquivo(s) do domínio.`,
   erros:['Medir acoplamento pelo diagrama da wiki, não pelos imports.','Achar que JPA “abstrai o banco”: abstrai SQL, não sequências, tipos, locks e queries nativas.']}),
 Q('ArchUnit desligado, 40% dos commits trazem um import de infraestrutura para o domínio. Depois de alguns commits, trocamos o banco. O domínio…',['Continua isolado: as portas existem','Foi sendo acoplado aos poucos, e a troca passa a tocar o domínio','Não compila','Fica igual, porque o code review pega tudo'],1,
  'Arquitetura sem guarda erode. Portas no desenho não impedem um <code>import jakarta.persistence</code>; um teste de arquitetura impede.',
  {titulo:'Erosão sem guarda',situacao:'Sem ArchUnit; commits com import proibido entrando.',skill:'archunit',setup:{archunit:false,commits:10,proib:40,rest:1,kafka:0,testes:0},rotulo:'sem ArchUnit',
   ate:P=>(P.c.acop||0)>=3,tempo:12,resultado:P=>`${P.c.acop||0} import(s) de infraestrutura entraram no domínio; a próxima troca de banco toca esses arquivos.`,
   erros:['Confiar só em code review para regra mecânica.','Achar que pacote com nome “domain” garante alguma coisa.']}),
 Q('A API de margem caiu. Com portas e adaptador traduzindo exceções, o que o domínio vê?',['FeignException','Uma exceção do próprio domínio (MargemIndisponivel), que o adaptador web traduz para 503','Nada: o domínio tenta de novo sozinho','Um timeout do Hystrix'],1,
  'O adaptador de saída converte a falha técnica para o vocabulário de dentro. O domínio não depende de Feign, e o adaptador de entrada escolhe o status HTTP.',
  {titulo:'API de margem fora',situacao:'Provedor de margem indisponível.',skill:'portas',setup:{margemApi:false,rest:6,kafka:2,acima:10,testes:0,commits:0},rotulo:'API fora',
   ate:P=>(P.c.indis||0)>=4,tempo:10,resultado:P=>`${P.c.indis||0} resposta(s) 503; nenhuma regra violada (${P.c.viol||0}).`,
   erros:['Capturar FeignException no caso de uso: o centro passa a depender do cliente HTTP.','Retry dentro do domínio: resiliência (Resilience4j) é preocupação do adaptador.']}),
 Q('Portas ligadas, testes do domínio com fakes, banco fora. Quanto tempo leva cada teste de regra?',['~6 s','~1 s','Centésimos de segundo, e passam','Falham por causa do banco'],2,
  'O fake implementa a porta em memória: o teste nem chega ao adaptador. É aqui que o hexagonal paga a conta.',
  {titulo:'Fakes nas portas',situacao:'Portas + fakes; banco caído.',skill:'testes',setup:{testeFake:true,banco:false,testes:10,rest:0,kafka:0,commits:0},rotulo:'fakes',
   ate:P=>((P.c.tOk||0))>=5,tempo:8,resultado:P=>`${P.c.tOk||0} teste(s) rápidos, média ${fmtS(tAvg(P))}, ${P.c.tFail||0} falhas.`,
   erros:['Usar mock com verify de cada chamada em vez de fake: o teste quebra a cada refatoração interna.','Esquecer de testar o adaptador real: o fake pode mentir sobre o banco.']})],

skills:[
 {id:'dependencia',nome:'Regra de dependência',curto:'Dependência',
  main:Q('Domínio importando JPA. Ligamos a troca Oracle → Postgres. O que o palco mostra no Domínio?',['Nada muda no domínio','O domínio fica vermelho: a troca tocou arquivos dele','Só o nó JPA muda','A API de margem cai'],1,'Acoplado, a mudança de infraestrutura atravessa a regra.',
   {setup:{portas:false,troca:true,rest:2,kafka:0,testes:0,commits:0},rotulo:'troca acoplada',ate:P=>P.s.trocou,tempo:4,resultado:P=>`${P.s.tocDom} arquivo(s) do domínio tocados.`}),
  nar:Q('Para onde apontam os imports na arquitetura hexagonal?',['Do domínio para os adaptadores','Dos adaptadores para dentro (aplicação e domínio)','Em qualquer direção, desde que tenha interface'],1,'Adaptador conhece porta; porta e domínio não conhecem adaptador.'),
  devil:Q('Em execução o domínio chama o banco. Então o domínio depende do banco, certo?',['Certo','Não: o fluxo vai para fora, mas a dependência de código aponta para dentro, porque o domínio só conhece a interface que ele mesmo definiu','Depende do framework'],1,'Inversão de dependência: o fluxo e a dependência apontam em sentidos opostos na fronteira.'),
  explica:'<b>Regra de dependência:</b> <code>adapter → application (portas) → domain</code>. O domínio não importa Spring, JPA nem Feign. Em execução o fluxo sai do centro (consulta margem, grava), mas pela interface que o centro definiu. Resultado: trocar infraestrutura muda <b>adaptador + configuração</b>, não regra.',
  reteste:Q('Uma classe do domínio tem <code>@Entity</code> e <code>@Column</code>. Isso viola a regra?',['Não, são só anotações','Sim: o domínio passa a depender de jakarta.persistence e do esquema do banco','Só se usar Hibernate'],1,'Anotação é import. Muitos times aceitam o trade-off conscientemente, mas é acoplamento.'),
  tarefa:{texto:'Troque o banco de <b>Oracle para Postgres</b> tocando <b>zero arquivos do domínio</b>.',setup:{portas:false,troca:false,commits:0,rest:2,kafka:0,testes:0},check:P=>P.s.trocou&&P.s.tocDom===0,
   dica:'Primeiro faça o domínio depender só das portas, depois ligue a troca. Se já trocou acoplado, ajuste e use “Reiniciar palco”.',ok:'A troca ficou no adaptador e na configuração.'}},
 {id:'portas',nome:'Portas de entrada e saída',curto:'Portas',
  main:Q('Domínio acoplado ao JPA, testes configurados para fake, banco fora. Os testes passam?',['Passam: o fake está ligado','Falham: sem porta de saída, não há onde plugar o fake','Passam, só que lentos'],1,'Fake implementa uma porta. Sem porta, o teste vai ao banco.',
   {setup:{portas:false,testeFake:true,banco:false,testes:10,rest:0,kafka:0,commits:0},rotulo:'sem portas',ate:P=>(P.c.tFail||0)>=3,tempo:8,resultado:P=>`${P.c.tFail||0} teste(s) falharam.`}),
  nar:Q('Quem define a interface <code>SalvarPropostaPort</code>?',['O adaptador JPA','O lado de dentro (aplicação), com nomes do negócio','O Spring Data'],1,'A porta pertence a quem precisa dela.'),
  devil:Q('Por que não usar o <code>JpaRepository</code> do Spring Data como porta de saída? Ele já é uma interface.',['Pode, é a mesma coisa','Porque ele traz o vocabulário e os tipos do JPA (Entity, Pageable, flush) para dentro; a porta deve falar a língua do negócio','Porque é lento'],1,'Interface não basta: a porta é do domínio, não do framework.'),
  explica:'<b>Porta de entrada</b> (driving): o que a aplicação oferece, ex. <code>ContratarConsignadoUseCase</code>. <b>Porta de saída</b> (driven): o que ela precisa, ex. <code>MargemPort</code>, <code>SalvarPropostaPort</code>, definidas dentro, com vocabulário do negócio. Adaptadores implementam (saída) ou chamam (entrada) as portas. Fakes de teste são só mais um adaptador.',
  reteste:Q('A API de margem muda de REST para gRPC. O que muda?',['O caso de uso e o domínio','Só o adaptador que implementa MargemPort (e a configuração)','A porta MargemPort'],1,'A porta fala de margem, não de protocolo.'),
  tarefa:{texto:'Os testes do domínio já estão configurados para <b>fakes</b>, mas falham com o <b>banco fora</b>. Faça os <b>últimos 5 testes</b> passarem sem religar o banco.',setup:{portas:false,testeFake:true,banco:false,testes:10,rest:0,kafka:0,commits:0},restricao:c=>!c.banco,
   check:P=>{const w=last(P.w.testes,5);return w.length===5&&w.every(x=>x==='ok')},dica:'O fake precisa de uma interface para implementar.',ok:'Com portas, o fake entra no lugar do banco.'}},
 {id:'adaptadores',nome:'Adaptadores traduzem, não decidem',curto:'Adaptadores',
  main:Q('Regra no controller e o Kafka entrando com 40% acima da margem. O que aparece?',['Recusas nos dois canais','Tokens vermelhos chegando ao banco pelo caminho do Kafka','Nada, o listener valida'],1,'Só um adaptador aplica a regra.',
   {setup:{regraNoDominio:false,kafka:8,rest:3,acima:40,testes:0,commits:0},rotulo:'regra no controller',ate:P=>(P.c.viol||0)>=2,tempo:12,resultado:P=>`${P.c.viol||0} gravadas acima da margem.`}),
  nar:Q('O que é responsabilidade do controller?',['Calcular a margem disponível','Traduzir HTTP ↔ comando e validar formato','Decidir se a proposta é aprovada'],1,'Formato é borda; regra é centro.'),
  devil:Q('“Validar no controller é mais rápido: falha antes de chamar o resto.” Vale mover a regra para lá?',['Vale','Não: validação de formato pode ficar na borda, regra de negócio não; cada canal novo teria que copiá-la','Só se tiver cache'],1,'Formato (CPF com 11 dígitos) na borda; margem no domínio.'),
  explica:'Adaptador <b>traduz</b> entre o mundo e uma porta: HTTP → comando, evento → comando, decisão → JSON, entidade de domínio → <code>@Entity</code>, <code>FeignException</code> → exceção do domínio. Decisão de negócio no adaptador só vale para aquele canal.',
  reteste:Q('Onde fica a conversão de <code>FeignException</code> para <code>MargemIndisponivel</code>?',['No domínio','No adaptador de saída Feign','No controller'],1,'Quem conhece Feign é o adaptador.'),
  tarefa:{texto:'Com o Kafka mandando 50% de propostas acima da margem, faça as <b>últimas 10 decisões</b> saírem <b>sem nenhuma violação</b>.',setup:{regraNoDominio:false,kafka:10,rest:3,acima:50,testes:0,commits:0},restricao:c=>c.kafka>=8&&c.acima>=40,
   check:P=>{const w=last(P.w.dec,10);return w.length===10&&!w.includes('fail')},dica:'Não diminua o Kafka: mude onde a regra mora.',ok:'Uma regra, todos os canais.'}},
 {id:'testes',nome:'Testes por camada',curto:'Testes',
  main:Q('Portas ligadas, mas testes do domínio com Spring + banco, banco fora. A suíte…',['Passa','Falha sem nenhum erro de regra','Pula'],1,'Portas permitem fakes; o teste precisa usá-los.',
   {setup:{testeFake:false,banco:false,testes:10,rest:0,kafka:0,commits:0},rotulo:'testes acoplados',ate:P=>(P.c.tFail||0)>=3,tempo:8,resultado:P=>`${P.c.tFail||0} falharam.`}),
  nar:Q('Qual teste é o certo para o mapeamento <code>Proposta → PropostaEntity</code>?',['Unitário com fake','@DataJpaTest com banco real (Testcontainers)','@WebMvcTest'],1,'O que pode quebrar ali é o banco: teste com banco.'),
  devil:Q('Se tudo tem fake, para que testar o adaptador JPA? O domínio já está coberto.',['Não precisa','Precisa: o fake pode divergir do banco real (constraint, tipo, transação); poucos testes de integração por adaptador','Só em produção'],1,'Pirâmide: muitos no centro, poucos e focados na borda.'),
  explica:'<b>Centro</b>: JUnit puro com fakes, milissegundos, a maior parte da suíte. <b>Adaptadores de saída</b>: integração com a dependência real (Testcontainers). <b>Adaptadores de entrada</b>: <code>@WebMvcTest</code> com o caso de uso mockado. <b>Arquitetura</b>: ArchUnit. Poucos testes de ponta a ponta.',
  reteste:Q('Um teste de regra da margem leva 6 s e falha quando o banco de homologação cai. Diagnóstico?',['Regra errada','Teste no anel errado: regra testada através da infraestrutura','Precisa de mais retry'],1,'Teste a regra no centro.'),
  tarefa:{texto:'Banco ligado, mas a suíte está lenta. Deixe os <b>últimos 6 testes</b> rápidos (<b>azuis</b>) sem desligar testes.',setup:{testeFake:false,banco:true,testes:10,rest:0,kafka:0,commits:0},restricao:c=>c.testes>=6,
   check:P=>{const w=last(P.w.testes,6);return w.length===6&&w.every(x=>x==='ok')},dica:'O que torna o teste lento é o caminho até o banco.',ok:'Regra testada no centro, em centésimos.'}},
 {id:'archunit',nome:'Guarda da arquitetura',curto:'ArchUnit',
  main:Q('Sem ArchUnit e 40% dos commits com import proibido. O que acontece com o domínio?',['Nada','Acoplamentos entram e o domínio fica vermelho','O compilador barra'],1,'Sem guarda, a fronteira erode.',
   {setup:{archunit:false,commits:10,proib:40,rest:1,kafka:0,testes:0},rotulo:'sem guarda',ate:P=>(P.c.acop||0)>=2,tempo:10,resultado:P=>`${P.c.acop||0} acoplamento(s) entraram.`}),
  nar:Q('Que outra forma, além do ArchUnit, impede o domínio de importar Spring?',['Comentário no código','Módulo Maven separado sem dependência de Spring','Nome do pacote'],1,'Se o módulo não tem a dependência, não compila.'),
  devil:Q('Code review experiente já pega isso. ArchUnit não é burocracia?',['É burocracia','Não: regra mecânica deve ser checada por máquina; o review fica para o que exige julgamento','Só serve em time grande'],1,'Review esquece numa sexta-feira; o CI não.'),
  explica:'Arquitetura que não é testada <b>erode</b>. ArchUnit escreve a regra de dependência como teste (<code>noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat()...</code>) ou usa <code>onionArchitecture()</code>. Alternativa mais forte: módulos Maven/Gradle separados.',
  reteste:Q('Depois de 3 imports proibidos entrarem, o que acontece na próxima troca de banco?',['Nada','Ela toca esses arquivos do domínio','Fica mais rápida'],1,'Acoplamento acumulado vira custo de mudança.'),
  tarefa:{texto:'Com 40% dos commits trazendo import proibido, faça <b>6 commits seguidos</b> sem <b>nenhum acoplamento novo</b> entrar no domínio.',setup:{archunit:false,commits:10,proib:40,rest:1,kafka:0,testes:0},restricao:c=>c.proib>=40&&c.commits>0,
   check:P=>P.s.streak>=6,dica:'Não reduza a taxa de imports proibidos: coloque uma guarda no CI.',ok:'A fronteira agora é verificada a cada commit.'}}],

diagnostico:[
 Q('Na arquitetura hexagonal, quem define a interface do repositório que o caso de uso usa?',['O framework de persistência','O lado de dentro (aplicação/domínio)','O adaptador','O banco','Não sei'],1,'',{skill:'portas'}),
 Q('Os imports de código apontam…',['Do domínio para os adaptadores','Dos adaptadores para o domínio','Em qualquer direção','Do banco para o domínio','Não sei'],1,'',{skill:'dependencia'}),
 Q('Uma regra de negócio no @RestController…',['É o lugar certo','Só vale para o canal HTTP','É mais segura','Vale para todos os canais','Não sei'],1,'',{skill:'adaptadores'}),
 Q('Teste de regra de domínio, idealmente…',['@SpringBootTest com banco','JUnit puro com fakes nas portas','Teste manual','Só E2E','Não sei'],1,'',{skill:'testes'}),
 Q('Como garantir no CI que o domínio não importe JPA?',['Code review','Teste de arquitetura (ArchUnit) ou módulo separado','Comentário no pacote','Não dá','Não sei'],1,'',{skill:'archunit'})],

final:{pergunta:Q('Olhe o palco: regra no controller, domínio acoplado, testes no banco caído, sem ArchUnit. O que você muda <b>primeiro</b>?',['Trocar o banco por Postgres','Mover a regra para o domínio, porque hoje há dinheiro errado sendo gravado pelo Kafka','Ligar o ArchUnit','Criar fakes'],1,'Primeiro estanque o dano de negócio (violações). Depois portas + fakes para testar, depois a guarda para não regredir.',
  {setup:{portas:false,regraNoDominio:false,testeFake:false,archunit:false,banco:false,kafka:8,rest:3,acima:40,testes:6,commits:6,proib:30},rotulo:'serviço em pane',tempo:4}),
 tarefa:{texto:'Recupere o serviço sem religar o banco: <b>últimas 10 decisões sem violação</b>, <b>últimos 5 testes rápidos</b> e <b>4 commits seguidos</b> sem acoplamento novo.',
  setup:{portas:false,regraNoDominio:false,testeFake:false,archunit:false,banco:false,kafka:8,rest:3,acima:40,testes:8,commits:8,proib:30},restricao:c=>!c.banco&&c.kafka>=6,
  check:P=>{const d=last(P.w.dec,10),t=last(P.w.testes,5);return d.length===10&&!d.includes('fail')&&t.length===5&&t.every(x=>x==='ok')&&P.s.streak>=4},
  dica:'Regra no domínio, domínio dependendo de portas, testes com fakes e ArchUnit ligado.',ok:'Regra no centro, testada em milissegundos e protegida no CI.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários construídos para estudo, com regras públicas. Não são casos reais documentados.',itens:[
  ['Case 1 · Tirar a regra do controller','<p><b>Contexto.</b> Serviço Spring de simulação de consignado com a margem calculada no controller. <b>Problema.</b> Um segundo canal (Kafka) precisa da mesma regra. <b>Objetivo.</b> Uma regra, dois canais. <b>Restrições.</b> Sem parar entregas. <b>Solução.</b> (1) Teste de caracterização do endpoint atual; (2) extrair <code>MargemConsignavel</code> para o domínio; (3) criar <code>ContratarConsignadoUseCase</code> e fazer o controller chamá-lo; (4) listener chama a mesma porta. <b>Alternativas.</b> Copiar a validação no listener (rápido, diverge depois). <b>Resultado.</b> Mesma decisão nos dois canais. <b>Aprendizado.</b> Comece pela porta de entrada: é a que mais rende no primeiro dia.</p>'],
  ['Case 2 · Legado com JPA no domínio','<p><b>Contexto.</b> Aplicação legada com <code>@Entity</code> usada como modelo de negócio, regras em services de 2 mil linhas e testes que sobem o contexto inteiro (minutos). <b>Problema.</b> Toda mudança de regra quebra algo em outro lugar. <b>Objetivo.</b> Testes de regra em segundos e fronteiras claras, sem reescrever. <b>Solução.</b> Por caso de uso, não big bang: escolha o mais alterado, crie as portas de saída que ele usa, mova a regra para classes puras, mantenha a <code>@Entity</code> como modelo do adaptador com um mapper. ArchUnit começa com <code>freeze()</code> (congela violações existentes e barra novas). <b>Trade-off.</b> Mapeamento a mais; em troca, regra testável. <b>Aprendizado.</b> Hexagonal se adota de fora para dentro, um fluxo por vez.</p>'],
  ['Case 3 · Troca de provedor e múltiplos canais','<p><b>Contexto.</b> Consulta de margem vem de um provedor externo que será substituído; propostas chegam por app (REST), parceiros (Kafka) e lote noturno. <b>Problema.</b> O cliente HTTP antigo vaza tipos e exceções por todo o código. <b>Restrições.</b> Os dois provedores convivem por 3 meses (feature flag por convênio). <b>Solução.</b> <code>MargemPort</code> com dois adaptadores e um adaptador roteador escolhendo por convênio; resiliência (timeout, circuit breaker) dentro de cada adaptador; contrato de teste comum que os dois adaptadores devem passar. <b>Decisão.</b> Fallback entre provedores só se o negócio aceitar dados de fontes diferentes. <b>Aprendizado.</b> Porta estável, adaptadores intercambiáveis e testados pelo mesmo contrato.</p>']]}]},
 {tipo:'grupo',titulo:'Erros, antipadrões e trade-offs',blocos:[
  {tipo:'acordeao',titulo:'Antipadrões',itens:[
   ['Domínio anêmico','Portas perfeitas e entidades só com getters; a regra fica no caso de uso ou no adaptador. O hexágono vira burocracia sem centro.'],
   ['Uma interface por classe','Porta para tudo (inclusive para o próprio domínio). Porta é fronteira com o mundo; dentro do hexágono, classe concreta basta.'],
   ['Porta genérica','<code>Repository&lt;T, ID&gt;</code> com 20 métodos como porta: vaza paginação e flush. Prefira portas pequenas pelo que o caso de uso precisa.'],
   ['@Entity como domínio','Economiza mapper e amarra a regra ao esquema (lazy loading, construtor vazio, setters). Aceitável em CRUD; caro em domínio rico.'],
   ['Caso de uso chamando caso de uso','Cria acoplamento horizontal e transações confusas. Extraia a regra comum para o domínio.'],
   ['Adaptador com regra','O mais comum: “só um if” no controller ou no listener. Vale para um canal e não para os outros.']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Você ganha','Você paga'],rows:[['Regra testável em milissegundos','Mais tipos: portas, DTOs, mappers'],['Troca de infraestrutura localizada','Indireção: mais arquivos para seguir o fluxo'],['Vários canais com a mesma regra','Disciplina (e um guarda no CI) para não erodir'],['Onboarding guiado pela estrutura','Curva de aprendizado e debates sobre “onde fica isso”']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[
  {tipo:'tabela',titulo:'Camadas × Hexagonal × Onion × Clean × Vertical slices',head:['Estilo','Ideia central','Direção da dependência','Bom para','Cuidado'],rows:[
   ['<b>Camadas</b>','web → serviço → repositório','De cima para baixo; serviço depende do repositório concreto','CRUD, times pequenos','Regra vaza para todas as camadas; banco no centro'],
   ['<b>Hexagonal</b>','Dentro × fora, por portas e adaptadores','Para dentro','Regra relevante + vários canais/integrações','Cerimônia em serviços simples'],
   ['<b>Onion</b>','Anéis: domínio, serviços de domínio, aplicação, infra','Para dentro','DDD com domínio rico','Mesmo custo do hexagonal; mais anéis'],
   ['<b>Clean</b>','Entities, use cases, interface adapters, frameworks','Para dentro (Dependency Rule)','Mesmo que hexagonal; vocabulário popular','Seguir o diagrama ao pé da letra (presenters, interactors) em Java/Spring vira excesso'],
   ['<b>Vertical slices</b>','Organiza por funcionalidade, não por camada técnica','Dentro de cada fatia, livre','Muitos fluxos independentes','Duplicação entre fatias; combina com hexagonal por fatia']],
   nota:'Hexagonal, Onion e Clean compartilham a mesma regra: dependências apontam para a política de negócio. Diferem em vocabulário e número de anéis.'},
  {tipo:'classificar',titulo:'Onde mora? (classifique)',intro:'Toque para ver a resposta.',itens:[
   ['Cálculo da margem disponível','Domínio','É regra de negócio pura.'],
   ['Conversão JSON → ContratarCommand','Adaptador de entrada','Tradução de protocolo.'],
   ['Interface MargemPort','Aplicação (porta de saída)','Definida por quem precisa.'],
   ['@FeignClient do provedor de margem','Adaptador de saída','Detalhe de protocolo.'],
   ['@Bean que liga o serviço às portas','Configuração (composition root)','Único lugar que conhece todos.'],
   ['Circuit breaker da API de margem','Adaptador de saída','Resiliência é detalhe de integração.']]}]},
 {tipo:'grupo',titulo:'Banca: o arquiteto pergunta',blocos:[{tipo:'revelar',intro:'Responda em voz alta antes de abrir.',itens:[
  {q:'Por que não camadas, que todo mundo conhece?',partes:[['30 segundos.','Em camadas o serviço depende do repositório concreto e a regra se espalha. Com portas, a regra fica num lugar, testável sem banco, e cada canal novo é só um adaptador.'],['Aperto.','E o custo de mappers? Resposta: aceito onde há regra; em CRUD fino, camadas bastam.','mid']]},
  {q:'@Transactional no caso de uso não quebra a regra?',partes:[['Resposta.','É acoplamento pragmático e comum: a aplicação conhece a anotação do Spring, o domínio não. Alternativa pura: um decorator transacional na configuração.'],['Cuidado.','Nunca no domínio, e nunca transação abrindo chamada HTTP longa.','warn']]},
  {q:'Como você sabe que a arquitetura não erodiu?',partes:[['Resposta.','ArchUnit no CI (ou módulos separados) e o tempo da suíte de regra como métrica.'],['Evidência.','Imports proibidos barrados por build, não por review.','mid']]}]}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Interface e polimorfismo · Inversão de dependência (D do SOLID) · Coesão e acoplamento'],
  ['Centrais','Hexágono · Porta de entrada · Porta de saída · Adaptador · Regra de dependência · Composition root'],
  ['Práticos','Pacotes por anel · Mappers · Exceções de domínio · Testes por camada · ArchUnit · Módulos Maven'],
  ['Avançados','DDD tático (agregados, value objects) · Event-driven com portas · Strangler fig em legado · Modular monolith'],
  ['Próximos labs','SOLID · Design patterns (Adapter, Strategy) · Testes (Testcontainers, contrato)']]},
 {tipo:'lista',titulo:'Referências',itens:['Alistair Cockburn, “Hexagonal architecture” (2005), alistair.cockburn.us','Robert C. Martin, “The Clean Architecture” (blog, 2012) e o livro <i>Clean Architecture</i> (2017)','Jeffrey Palermo, “The Onion Architecture” (2008)','ArchUnit User Guide (archunit.org), seção Architectures/onionArchitecture','Tom Hombergs, <i>Get Your Hands Dirty on Clean Architecture</i> (exemplos Java/Spring)']},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Driving adapter','Adaptador que aciona a aplicação (controller, listener, teste).'],['Driven adapter','Adaptador acionado pela aplicação (JPA, Feign, fila).'],['Use case','Porta de entrada; uma operação de negócio.'],['Fake','Implementação simples e funcional de uma porta, em memória, para testes.'],['Composition root','Lugar onde as dependências são ligadas (configuração Spring).']]}]
};
})();
