/* Tema: DDD tático — linguagem ubíqua, bounded context, entity, value object, aggregate e invariantes,
   domain events, repository e anti-corruption layer. O motor não muda.
   Domínio: banco fictício (conta corrente, débitos, tarifas, câmbio). Nada interno de instituição real. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Um comando por intervalo, em ciclo determinístico de 8 (sem sorteio):
   0,1 débito de R$ 30 pelo app · 2 dois débitos de R$ 70 CONCORRENTES na mesma conta ·
   3 débito em USD vindo do câmbio · 4,7 crédito de R$ 100 · 5 tarifa em lote de R$ 250 (batch) ·
   6 débito de R$ 500 (deve ser barrado). A cada 8 s o core legado sincroniza o limite diário.
   Saldo inicial R$ 300. Com tudo ligado, o ciclo volta a R$ 300: 270, 240, 170→100, 100, 200, 200, 200, 300. */
function ok(P){P.count('debOk');P.win('ops','ok')}
function negado(P,motivo){P.count('negados');P.win('ops','mid');P.log('negado',{motivo})}
function viola(P,tipo){const s=P.s;s[tipo]=(s[tipo]||0)+1;P.count('viol');P.win('ops','fail');P.flash('db','alert');P.log('violacao',{tipo})}
function persiste(P,nome,kind){kind=kind||'ok';
 P.send('agg','repo',kind,()=>P.send('repo','db',kind));
 P.send('agg','evt',kind,()=>P.send('evt','fraude',kind,()=>{P.s.ev++;P.log('evento',{nome})}))}
function debito(P,v){const s=P.s;
 P.path(['canal','app','agg'],'ok',()=>{
  if(s.saldo<v){P.send('agg','app','blocked');return negado(P,'saldo insuficiente')}
  s.saldo-=v;s.ver++;persiste(P,'DebitoRealizado');ok(P)})}
function credito(P,v){const s=P.s;P.path(['canal','app','agg'],'ok',()=>{s.saldo+=v;s.ver++;persiste(P,'CreditoRealizado');P.win('ops','ok')})}
function par(P){const c=P.cfg,s=P.s,v=70;
 P.send('canal','app','ok');P.send('canal','app','ok',()=>P.send('app','agg','ok',()=>P.send('app','agg','ok',()=>{
  const lido=s.saldo;
  if(lido<v){negado(P,'saldo insuficiente (par)');return}
  if(!c.versao){ // os dois leram o mesmo saldo e os dois gravam: lost update
   s.saldo=lido-v;s.ver++;P.count('debOk',2);persiste(P,'DebitoRealizado');persiste(P,'DebitoRealizado','fail');
   s.parStreak=0;viola(P,'lost');return}
  // com @Version: o primeiro grava, o segundo recebe OptimisticLockException
  s.saldo=lido-v;s.ver++;persiste(P,'DebitoRealizado');P.count('debOk');
  P.count('conflitos');P.flash('repo','mid');s.parStreak++;
  if(!c.evtApos){P.count('fantasmas');s.evtStreak=0;P.send('agg','evt','fail',()=>P.send('evt','fraude','fail'));P.log('fantasma',{})}
  else s.evtStreak++;
  // retry do comando: recarrega o agregado (versão nova) e reaplica a regra
  P.send('repo','agg','mid',()=>{if(s.saldo>=v){s.saldo-=v;s.ver++;persiste(P,'DebitoRealizado');P.count('debOk');P.win('ops','mid')}
   else {P.send('agg','app','blocked');negado(P,'saldo insuficiente após retry')}})})))}
function usd(P){const c=P.cfg,s=P.s;
 P.path(['canal','app','agg'],'mid',()=>{
  if(c.vo){s.moedaStreak++;P.send('agg','app','blocked');negado(P,'MoedaDiferenteException: USD em conta BRL')}
  else {s.saldo-=20;s.moedaStreak=0;persiste(P,'DebitoRealizado','fail');viola(P,'moeda')}})}
function tarifa(P){const c=P.cfg,s=P.s,v=250;
 if(c.invRaiz){P.path(['batch','app','agg'],'ok',()=>{s.batchStreak++;
   if(s.saldo>=v){s.saldo-=v;s.ver++;persiste(P,'TarifaCobrada');ok(P)}
   else {P.send('agg','app','blocked');negado(P,'tarifa vai para cobrança pendente')}})}
 else P.send('batch','repo','fail',()=>{ // setSaldo direto, sem passar pela raiz
   s.saldo-=v;s.ver++;P.send('repo','db','fail');
   if(s.saldo<0){s.batchStreak=0;viola(P,'neg')}else{s.batchStreak++;ok(P)}})}
function sync(P){const c=P.cfg,s=P.s;
 if(c.acl)P.send('legado','acl','mid',()=>P.send('acl','app','ok',()=>{s.aclStreak++;P.count('aclOk');P.log('acl',{limite:'R$ 150,00'})}));
 else P.send('legado','app','fail',()=>{s.aclStreak=0;P.count('acl');P.flash('app','alert');P.log('vazou',{limite:'15000 lido como R$ 15.000'})})}
function comando(P){const s=P.s,k=s.i++%8;
 if(k===0||k===1)debito(P,30);else if(k===2)par(P);else if(k===3)usd(P);else if(k===4||k===7)credito(P,100);
 else if(k===5){if(P.cfg.batch)tarifa(P)}else debito(P,500)}

const palco={
 nodes:[
  {id:'canal',label:'App/Canal',x:.1,y:.16},{id:'app',label:'App Svc',x:.36,y:.16},{id:'agg',label:'Conta raiz',x:.62,y:.16},{id:'repo',label:'Repository',x:.88,y:.16},
  {id:'acl',label:'ACL',x:.1,y:.5},{id:'batch',label:'Batch',x:.36,y:.5},{id:'evt',label:'Eventos',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'legado',label:'Legado',x:.1,y:.84},{id:'fraude',label:'Ctx Fraude',x:.62,y:.84}],
 edges:[{from:'canal',to:'app'},{from:'app',to:'agg'},{from:'agg',to:'repo'},{from:'repo',to:'db'},{from:'agg',to:'evt'},{from:'evt',to:'fraude'},
  {from:'batch',to:'app',show:c=>c.invRaiz},{from:'batch',to:'repo',dash:true,show:c=>!c.invRaiz},
  {from:'legado',to:'acl',show:c=>c.acl},{from:'acl',to:'app',show:c=>c.acl},{from:'legado',to:'app',dash:true,bend:.18,show:c=>!c.acl}],
 defaults:{ops:6,invRaiz:true,versao:true,vo:true,evtApos:true,acl:true,batch:true},
 controls:[
  {type:'range',key:'ops',label:'Comandos por minuto (simulado)',min:0,max:12},
  {type:'toggle',key:'invRaiz',label:'Invariante do saldo',onTxt:'na raiz do agregado',offTxt:'no service + setSaldo público'},
  {type:'toggle',key:'versao',label:'Versão otimista (@Version) na Conta'},
  {type:'toggle',key:'vo',label:'Valor',onTxt:'Value Object Dinheiro(valor, moeda)',offTxt:'long solto'},
  {type:'toggle',key:'evtApos',label:'Evento de domínio',onTxt:'publicado após o commit',offTxt:'publicado na hora'},
  {type:'toggle',key:'acl',label:'Anti-Corruption Layer no core legado'},
  {type:'toggle',key:'batch',label:'Batch de tarifas ligado'}],
 presets:[
  {label:'Modelo saudável',cfg:{}},
  {label:'Modelo anêmico (setter público)',cfg:{invRaiz:false}},
  {label:'Sem versão: débitos concorrentes',cfg:{versao:false}},
  {label:'Valor como long',cfg:{vo:false}},
  {label:'Evento antes do commit',cfg:{evtApos:false}},
  {label:'Legado sem ACL',cfg:{acl:false}},
  {label:'Tudo desligado',cfg:{invRaiz:false,versao:false,vo:false,evtApos:false,acl:false}}],
 counters:[
  {key:'debOk',label:'Débitos efetivados'},
  {key:'negados',label:'Barrados pela regra',tone:'mid'},
  {key:'conflitos',label:'Conflitos de versão',tone:'mid'},
  {key:'viol',label:'Invariantes violadas',tone:'fail'},
  {key:'fantasmas',label:'Eventos fantasma',tone:'fail'},
  {key:'acl',label:'Conceito do legado vazado',tone:'fail'}],
 windows:[{key:'ops',label:'Últimos comandos',size:10}],
 legend:[['ok','efetivado com invariantes preservadas'],['mid','barrado pela regra, conflito ou tradução'],['fail','invariante violada ou evento falso'],['mute','resposta de recusa']],
 configNome:'Conta.java + application.yml (simulação)',
 init(){return {saldo:300,ver:0,i:0,ev:0,lost:0,neg:0,moeda:0,parStreak:0,evtStreak:0,moedaStreak:0,batchStreak:0,aclStreak:0}},
 tick(P){const c=P.cfg;if(c.ops>0)P.every('cmd',6/c.ops,()=>comando(P));P.every('sync',8,()=>sync(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('canal',{st:c.ops>0?'on':'off',sub:c.ops+'/min'});
  P.node('app',{st:c.acl?'on':'mid',sub:c.invRaiz?'orquestra':'tem a regra'});
  P.node('agg',{st:s.saldo<0?'alert':c.invRaiz?'on':'mid',sub:'R$ '+s.saldo+' · v'+s.ver});
  P.node('repo',{st:c.versao?'on':'mid',sub:c.versao?'@Version':'sem versão'});
  P.node('db',{st:(s.lost||s.neg||s.moeda)?'alert':'idle',sub:(s.lost+s.neg+s.moeda)?(s.lost+s.neg+s.moeda)+' violações':'consistente'});
  P.node('evt',{st:c.evtApos?'on':'mid',sub:c.evtApos?'AFTER_COMMIT':'na hora'});
  P.node('fraude',{st:(P.c.fantasmas||0)?'alert':'idle',sub:s.ev+' eventos'});
  P.node('batch',{st:c.batch?(c.invRaiz?'on':'alert'):'off',sub:c.batch?(c.invRaiz?'via raiz':'setSaldo()'):'desligado'});
  P.node('acl',{st:c.acl?'on':'off',sub:c.acl?'traduz':'ausente'});
  P.node('legado',{st:'idle',sub:'LIM=15000'})},
 configText(c){return [
  '// Conta.java (trecho) — simulação didática',
  '@Entity class Conta {   // raiz do agregado',
  c.versao?'  @Version long versao;            // lock otimista':'  // sem @Version: último a gravar vence',
  c.vo?'  @Embedded Dinheiro saldo;        // record Dinheiro(BigDecimal valor, Moeda moeda)':'  long saldo;                      // centavos? reais? qual moeda?',
  c.invRaiz?'  void debitar(Dinheiro v) { if (saldo.menorQue(v)) throw new SaldoInsuficiente(); ... }':'  public void setSaldo(long s) { this.saldo = s; }  // regra mora no service',
  c.evtApos?'  // registerEvent(new DebitoRealizado(...)) → publicado no AFTER_COMMIT':'  // publisher.publish(new DebitoRealizado(...)) dentro do método',
  '}',
  '# application.yml (simulação)',
  'batch.tarifas.enabled: '+c.batch,
  'batch.tarifas.caminho: '+(c.invRaiz?'conta.cobrarTarifa()':'repository.save(setSaldo)'),
  'integracao.core-legado.acl: '+c.acl+(c.acl?'   # LIM=15000 (centavos) → Dinheiro(150.00, BRL)':'   # LIM entra cru no domínio'),
  'comandos_por_min: '+c.ops].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Saldo da conta fictícia: <b>R$ ${s.saldo}</b> (versão ${s.ver}).`);
  if(s.lost)t.push(`<b>${s.lost}</b> lost update(s): dois débitos aprovados, um só gravado. O cliente recebeu R$ 70 sem que o saldo caísse.`);
  if(s.neg)t.push(`<b>${s.neg}</b> vez(es) o batch gravou saldo negativo pelo setter, sem passar pela regra.`);
  if(s.moeda)t.push(`<b>${s.moeda}</b> débito(s) em USD foram subtraídos como se fossem reais.`);
  if(P.c.fantasmas)t.push(`O contexto de Fraude recebeu <b>${P.c.fantasmas}</b> evento(s) de débitos que nunca foram gravados.`);
  if(P.c.acl)t.push(`O limite do legado entrou cru <b>${P.c.acl}</b> vez(es): “15000” (centavos) virou R$ 15.000.`);
  if(P.c.conflitos&&c.versao)t.push(`${P.c.conflitos} conflito(s) de versão detectados e resolvidos com retry: é o custo visível da fronteira de consistência.`);
  if(!s.lost&&!s.neg&&!s.moeda&&!P.c.fantasmas&&!P.c.acl)t.push('Nenhuma invariante violada até agora.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Linguagem ubíqua','Vocabulário único, combinado entre negócio e engenharia, usado na conversa, nas histórias e no código, dentro de um contexto.','“Débito”, “tarifa pendente” e “bloqueio judicial” viram classes e métodos com esses nomes, não <code>updateStatus(3)</code>.','Um termo só vale dentro do seu contexto: “conta” no Contábil é plano de contas; em Conta Corrente é o produto do cliente.'],
 ['Bounded Context','Fronteira explícita onde um modelo e sua linguagem são consistentes. É fronteira de modelo, não necessariamente de deploy.','Conta Corrente, Fraude e Contabilidade são contextos diferentes; conversam por eventos ou APIs traduzidas.','Contexto ≠ microsserviço. Um monólito modular pode ter vários contextos; um serviço pode (mal) misturar dois.'],
 ['Entity','Objeto com identidade que persiste ao longo de mudanças de estado.','<code>Conta</code> com <code>ContaId</code>: muda saldo, continua a mesma conta.','Igualdade por identidade, não por atributos.'],
 ['Value Object','Objeto sem identidade, definido pelos seus valores, imutável e com validação no construtor.','<code>record Dinheiro(BigDecimal valor, Moeda moeda)</code>; <code>Cpf</code>; <code>Periodo</code>.','Elimina primitive obsession: somar BRL com USD vira erro de compilação ou exceção, não bug silencioso.'],
 ['Aggregate e raiz','Grupo de objetos tratado como unidade de consistência; só a raiz é acessível de fora e ela garante as invariantes dentro de uma transação.','<code>Conta</code> (raiz) protege “saldo disponível ≥ 0 salvo limite contratado”. Ninguém faz <code>setSaldo</code>.','Regra de Vernon: um agregado por transação; entre agregados, referência por ID e consistência eventual.'],
 ['Invariante','Regra que precisa ser verdadeira ao fim de toda transação que toca o agregado.','Saldo não fica abaixo do limite; soma das parcelas = valor financiado.','Invariante entre agregados (ex.: limite diário do cliente somando várias contas) pede outra estratégia: agregado maior, reserva, ou verificação eventual + compensação.'],
 ['Domain Event','Fato do domínio no passado, nomeado na linguagem ubíqua.','<code>DebitoRealizado</code>, <code>TarifaCobrada</code>.','Publique só depois do commit (ou via outbox, lab 25). Evento de algo que não aconteceu é mentira para os outros contextos.'],
 ['Repository','Abstração de coleção para carregar e salvar agregados inteiros pela raiz.','<code>ContaRepository.porId(ContaId)</code> e <code>salvar(Conta)</code>.','Um repositório por agregado, não por tabela. Não exponha query que devolve pedaço de agregado para alterar.'],
 ['Domain Service','Operação de domínio que não pertence naturalmente a uma entidade.','Cálculo de tarifa que depende de pacote, segmento e calendário.','Não vire depósito de regra: se a regra protege o estado de um agregado, ela mora no agregado.'],
 ['Anti-Corruption Layer','Camada de tradução que protege seu modelo do modelo de outro sistema.','Core legado manda <code>LIM=15000</code> em centavos e <code>SIT=B</code>; a ACL traduz para <code>Dinheiro(150.00, BRL)</code> e <code>Situacao.BLOQUEADA</code>.','Custa código e testes de contrato; compensa quando o modelo alheio é estranho, instável ou de outro dono.']];

window.TEMA={
id:'ddd-tatico',titulo:'DDD tático: agregados, invariantes e fronteiras',curto:'DDD tático',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring, JPA, arquitetura hexagonal). Domínio fictício de banco: conta corrente, tarifas e câmbio, com regras inventadas para o exercício. Pré-requisitos: labs 05 (JPA) e 09 (Hexagonal). Não cobre DDD estratégico a fundo (context mapping completo, Event Storming) nem Event Sourcing (lab 26).',
palco,
inicio:{titulo:'Onde a regra mora decide se ela sobrevive',
 lead:'DDD tático é um conjunto de padrões para colocar regras de negócio dentro do modelo, com fronteiras de consistência explícitas. O ponto não é ter classes chamadas Entity e Repository: é garantir que “saldo nunca fica negativo” seja verdade para qualquer caminho que altere a conta, inclusive o batch das três da manhã e dois cliques simultâneos.',
 pontos:[['Problema','Regra espalhada em services, setters públicos e um modelo de dados que aceita qualquer estado. Cada novo caminho (batch, admin, fila) é uma chance de pular a regra.'],
  ['Mecanismo','Agregado com raiz que protege invariantes numa transação; value objects que tornam estados inválidos irrepresentáveis; eventos de domínio depois do commit; ACL para o modelo dos outros.'],
  ['Quando usar','Domínio com regras ricas, que mudam e custam caro quando quebram (dinheiro, crédito, limites).'],
  ['Quando evitar','CRUD de cadastro simples, relatório, integração “passa-dados”. Ali, entidade anêmica + validação de entrada é suficiente e mais barato.'],
  ['Propriedade do lab','Nenhum caminho viola uma invariante da Conta, nenhum outro contexto recebe evento de algo que não aconteceu e nenhum conceito do legado entra cru no modelo.']]},
labIntro:'Cada comando segue um ciclo fixo de 8 (débitos, par concorrente, débito em USD, créditos, tarifa em lote, débito grande). Use os presets para quebrar uma proteção de cada vez e observe qual contador acende.',

context:[
 {titulo:'Modelo anêmico: a regra mora no service',cfg:{invRaiz:false,vo:true,versao:true,evtApos:true,acl:true},
  texto:'O app chama o TransferenciaService, que confere o saldo. O batch de tarifas, escrito por outro time, faz conta.setSaldo(saldo - 250) e salva. A regra existe, mas não protege a conta: protege um caminho.',olhe:'o nó Batch em vermelho e o contador “Invariantes violadas” no comando 6 do ciclo.',foco:['batch','repo']},
 {titulo:'A raiz do agregado protege a invariante',cfg:{invRaiz:true},
  texto:'Sem setter público: o batch precisa chamar conta.cobrarTarifa(valor). A regra está num lugar só e vale para qualquer caminho. Sem saldo, a tarifa vira “cobrança pendente”, outra regra de negócio, explícita.',olhe:'o batch passando pelo App Service e pela raiz; o comando vira violeta (barrado), não vermelho.',foco:['batch','app','agg']},
 {titulo:'Dois débitos ao mesmo tempo',cfg:{versao:false},
  texto:'A raiz valida, mas cada requisição carregou sua própria cópia da Conta com saldo R$ 240. As duas aprovam R$ 70 e gravam R$ 170. Um débito sumiu: lost update. O agregado é fronteira de consistência só se a gravação respeitar a versão que foi lida.',olhe:'o par concorrente (comando 3 do ciclo) ficar vermelho.',foco:['agg','repo','db']},
 {titulo:'@Version: conflito visível e retry',cfg:{versao:true},
  texto:'Com lock otimista, a segunda gravação falha com OptimisticLockException. O app recarrega a conta e reaplica a regra. O custo aparece: conflitos e retentativas, maiores quanto maior o agregado.',olhe:'“Conflitos de versão” subindo em violeta e nenhuma violação nova.',foco:['repo']},
 {titulo:'Evento publicado cedo demais',cfg:{evtApos:false},
  texto:'O contexto de Fraude escuta DebitoRealizado. Se o evento sai dentro do método, antes do commit, a tentativa que perdeu o conflito também publica. Fraude analisa um débito que não existe.',olhe:'tokens vermelhos chegando no Ctx Fraude e o contador de eventos fantasma.',foco:['evt','fraude']},
 {titulo:'O legado fala outra língua',cfg:{evtApos:true,acl:false},
  texto:'O core legado manda LIM=15000 (centavos). Sem tradução, o domínio lê R$ 15.000. Com a ACL, o conceito estrangeiro vira Dinheiro(150.00, BRL) na fronteira e o modelo interno não aprende a língua do outro.',olhe:'a aresta tracejada legado → App Service e o contador “Conceito do legado vazado”.',foco:['legado','acl','app']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos (definição · exemplo · limite)',itens:CONC.map(c=>[c[0],`<p>${c[1]}</p><p><b>Exemplo.</b> ${c[2]}</p><p class="muted"><b>Limite.</b> ${c[3]}</p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Transaction Script / entidade anêmica','CRUD, regras poucas e estáveis, um único caminho de escrita','Vários caminhos alteram o mesmo estado (app, batch, fila, admin)','Menos código e curva menor; a regra fica duplicada ou pulável'],
   ['Agregado rico com raiz','Invariantes que precisam valer em toda escrita; regra muda com frequência','Telas de consulta, relatórios, dados sem regra','Regra num só lugar e testável sem banco; exige disciplina (sem setters) e mapeamento JPA cuidadoso'],
   ['Agregado grande (ex.: Cliente com todas as contas)','Invariante realmente cruza os objetos e precisa ser imediata','Alta concorrência: todo débito disputa a mesma versão','Consistência imediata; mais conflitos, locks e carga ao carregar'],
   ['Agregados pequenos + consistência eventual','Regra entre agregados tolera atraso (minutos) e tem compensação','Regulação exige bloqueio imediato (ex.: limite legal)','Escala e menos conflito; precisa de eventos, reconciliação e compensação'],
   ['ACL na integração','Modelo alheio estranho, instável ou de outro dono','Contexto parceiro com modelo já igual ao seu (Shared Kernel acordado)','Isola o domínio; custa tradutores, testes de contrato e manutenção']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Lost update em agregado sem versão','<p>Duas transações leem a mesma versão, aplicam a regra em memória e gravam. A última vence. Detecção: reconciliação saldo × lançamentos. Prevenção: <code>@Version</code> (otimista) ou <code>SELECT … FOR UPDATE</code> (pessimista, lab 16). Recuperação: estorno/ajuste contábil, nunca “editar o saldo”.</p>'],
   ['Agregado grande demais','<p>Colocar todas as contas e cartões dentro de Cliente parece “mais consistente”, mas cada débito carrega e trava tudo. Sinais: taxa de <code>OptimisticLockException</code> crescendo com o volume, latência p99 alta, consultas N+1 ao carregar. Mitigação: reduzir a fronteira e mover regras entre agregados para eventos.</p>'],
   ['Evento publicado antes do commit','<p>Consumidores reagem a fatos que sofreram rollback. Use <code>@TransactionalEventListener(phase = AFTER_COMMIT)</code> para efeitos locais e <b>outbox</b> para eventos que saem do processo (lab 25): AFTER_COMMIT sozinho ainda perde o evento se o processo cair entre o commit e a publicação.</p>'],
   ['Cerimônia sem domínio','<p>Value objects para tudo, repositórios genéricos, camadas vazias em um CRUD de parâmetros. Custo: onboarding, mapeamento e testes sem ganho. Sinal: classes de domínio sem nenhum método com regra.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual modelagem preserva a propriedade exigida com o menor custo?',itens:[
   ['Cadastro de feriados bancários usado por vários serviços','Entidade simples / CRUD','Não há invariante relevante além de validação de entrada.'],
   ['Débito em conta com tarifa em lote, app e fila de Pix','Agregado Conta com raiz e @Version','Vários caminhos de escrita e invariante financeira: a regra precisa estar na raiz.'],
   ['Limite diário de Pix somando 3 contas do mesmo cliente','Agregado LimiteDiario separado (reserva) ou verificação eventual com compensação, conforme exigência','Pôr as 3 contas num agregado gigante serializa todos os débitos do cliente.'],
   ['Integração com core legado que usa códigos de 1 letra','ACL na fronteira','O vocabulário do legado não pode virar linguagem ubíqua do contexto novo.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',itens:[
   ['Problem Statement','<p>Débitos em conta corrente chegam por app, Pix, batch de tarifas e câmbio. Precisamos que nenhuma combinação de caminhos ou concorrência viole as invariantes da conta, e que os outros contextos (Fraude, Contábil) recebam só fatos confirmados.</p>'],
   ['Requirements','<p><b>Funcionais:</b> debitar, creditar, cobrar tarifa, bloquear; publicar DebitoRealizado. <b>Não funcionais:</b> nenhuma violação de saldo (correção &gt; disponibilidade nesse fluxo), p99 &lt; 300 ms no débito (meta hipotética), auditoria por lançamento.</p>'],
   ['Constraints','<p>Banco relacional com transação local; core legado com modelo próprio e lento; times diferentes mantêm app e batch.</p>'],
   ['Capacity Estimation (hipotética)','<p>Premissas: 2.000.000 contas, 5 débitos/conta/dia, pico = 10× a média.<br>Débitos/dia = 2.000.000 × 5 = 10.000.000. Média = 10.000.000 / 86.400 ≈ <b>116/s</b>; pico ≈ <b>1.160/s</b>.<br>Concorrência <i>por conta</i>: 5 débitos/dia espalhados → colisão rara; conflitos de versão ficam concentrados em rajadas (ex.: dois cliques). Se o agregado fosse a <i>Agência</i> com 20.000 contas, cada agência teria 20.000 × 5 = 100.000 escritas/dia na mesma versão (≈ 1,2/s em média, ~12/s no pico): retry em cascata. A conta é o tamanho certo.</p>'],
   ['Architecture','<p>Hexagonal: adaptadores (REST, consumidor Pix, batch) → application service (transação, carrega/salva) → agregado Conta (regras) → repositório (porta). ACL como adaptador de saída para o legado.</p>'],
   ['Communication','<p>Síncrono dentro do contexto (comando → agregado). Entre contextos, assíncrono por eventos de domínio via outbox: Fraude e Contábil não precisam estar de pé para o débito acontecer. Use chamada síncrona só quando a resposta for necessária para decidir o comando (ex.: consulta de bloqueio judicial).</p>'],
   ['Data Strategy','<p>Uma tabela de conta com coluna <code>versao</code>; lançamentos append-only (lab 17); valores em <code>NUMERIC</code> + moeda, mapeados em <code>@Embeddable Dinheiro</code>.</p>'],
   ['Failure Analysis','<p>Conflito de versão → retry limitado (ex.: 3) e erro 409 ao cliente; queda após commit e antes do evento → outbox reenvia; legado devolve código desconhecido → ACL rejeita e alerta, não inventa.</p>'],
   ['Scalability','<p>Escala horizontal do app é livre porque a consistência está no banco por agregado. Gargalo provável: agregados quentes (contas de alto volume) — mitigação: particionar o agregado (ex.: sub-saldos) só se medido.</p>'],
   ['Security','<p>Comandos autorizados por objeto (lab 13); eventos sem dado pessoal desnecessário; ACL valida entradas do legado como dado não confiável.</p>'],
   ['Trade-off Matrix','<p>Agregado pequeno: + escala, + simplicidade; − regras entre agregados eventuais. Agregado grande: + consistência imediata; − conflitos e latência.</p>'],
   ['Decision Record (ADR curto)','<p><b>Contexto:</b> múltiplos caminhos de débito. <b>Decisão:</b> Conta é raiz de agregado com @Version; Dinheiro é VO; eventos via outbox; ACL para o core. <b>Consequências:</b> retry em conflitos; batch precisa usar a API do domínio; limite diário multi-conta vira agregado próprio.</p>']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Bounded Context × microsserviço','Contexto é fronteira de modelo e linguagem. Pode haver vários num monólito modular.'],
  ['Entity JPA × Entity do DDD','@Entity é mapeamento. Entity do DDD é identidade + comportamento. Pode ser a mesma classe, se o mapeamento não forçar setters.'],
  ['Repository DDD × Spring Data por tabela','Repositório DDD carrega/salva o agregado inteiro pela raiz; não existe ItemDeContaRepository alterando item solto.'],
  ['Domain Event × Integration Event','Domain event é interno ao contexto; o evento publicado para fora é um contrato versionado (lab 11/24) e pode ter outro formato.'],
  ['Domain Service × Application Service','Domain service contém regra de domínio sem estado. Application service orquestra transação, carga, autorização e chamada ao agregado, sem regra.']]}],

passosCfg:{},
passos:[
 {titulo:'Débito pela raiz',intro:'Do comando ao evento, com quem chama quem e o que trafega.',passos:[
  {t:'Comando chega',d:'O adaptador REST recebe <code>POST /contas/{id}/debitos</code> e monta <code>DebitarConta(contaId, Dinheiro)</code>. Nada de regra aqui.',foco:['canal','app'],caminho:['canal','app']},
  {t:'Carrega o agregado',d:'O application service abre a transação e pede <code>contas.porId(id)</code>. O repositório devolve a Conta inteira, com a versão lida.',foco:['app','repo'],caminho:['app','agg','repo'],code:'@Transactional\npublic void handle(DebitarConta cmd) {\n  Conta conta = contas.porId(cmd.contaId()).orElseThrow();\n  conta.debitar(cmd.valor());          // regra na raiz\n  contas.salvar(conta);                // UPDATE ... WHERE versao = ?\n}',hl:[3]},
  {t:'A raiz aplica a regra',d:'A Conta confere moeda, saldo e bloqueio. Se viola, lança exceção de domínio; nada é gravado.',foco:['agg'],code:'public void debitar(Dinheiro v) {\n  if (!v.moeda().equals(saldo.moeda())) throw new MoedaDiferente();\n  if (bloqueada) throw new ContaBloqueada(id);\n  if (saldo.menos(v).menorQue(limite.negativo())) throw new SaldoInsuficiente(id);\n  saldo = saldo.menos(v);\n  registerEvent(new DebitoRealizado(id, v, Instant.now()));\n}',hl:[1,3,5]},
  {t:'Grava com versão',d:'O UPDATE inclui <code>WHERE versao = :lida</code>. Se outra transação gravou antes, 0 linhas → <code>OptimisticLockException</code> → retry recarregando.',foco:['repo','db'],caminho:['agg','repo','db'],estado:['saldo 240, v7 (lido por 2 transações)','primeira grava v8; segunda falha e recarrega']},
  {t:'Evento após o commit',d:'Spring Data publica os eventos registrados no <code>save</code>; o listener com <code>AFTER_COMMIT</code> só roda se a transação confirmou. Para sair do processo com garantia, grave na outbox na mesma transação.',foco:['evt','fraude'],caminho:['agg','evt','fraude'],code:'@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)\nvoid on(DebitoRealizado e) { outboxRelay.notificar(); }',hl:[0]}]},
 {titulo:'Value Object Dinheiro',passos:[
  {t:'Primitive obsession',d:'<code>long valor</code> não diz se é centavo ou real, nem a moeda. Qualquer soma compila.',foco:['agg'],estado:['saldo -= valorUsd','R$ 20 sumiram de uma conta em reais']},
  {t:'Record imutável',d:'Valida no construtor, compara por valor e só oferece operações válidas.',code:'public record Dinheiro(BigDecimal valor, Moeda moeda) {\n  public Dinheiro {\n    Objects.requireNonNull(moeda);\n    valor = valor.setScale(moeda.casas(), RoundingMode.UNNECESSARY);\n  }\n  public Dinheiro menos(Dinheiro o) {\n    if (!moeda.equals(o.moeda)) throw new MoedaDiferente();\n    return new Dinheiro(valor.subtract(o.valor), moeda);\n  }\n}',hl:[3,6]},
  {t:'Mapeamento JPA',d:'<code>@Embeddable</code> (record suportado como embeddable a partir do Hibernate 6.2) ou um converter. A tabela continua com duas colunas: <code>saldo_valor NUMERIC(19,2)</code> e <code>saldo_moeda CHAR(3)</code>.',foco:['repo','db']},
  {t:'Câmbio é outra operação',d:'Converter USD em BRL é regra de outro contexto (Câmbio), com cotação e data. A Conta recebe já em BRL, ou recusa.',foco:['agg'],caminho:['canal','app','agg'],tipo:'mid'}]},
 {titulo:'ACL com o core legado',passos:[
  {t:'O que chega',d:'Registro posicional: <code>CTA=0001234;SIT=B;LIM=15000</code>. SIT=B no legado significa “baixada” (encerrada); no nosso contexto, “bloqueada” é outra coisa.',foco:['legado']},
  {t:'Tradutor na fronteira',d:'Adaptador de saída implementa a porta do domínio e traduz.',foco:['acl'],caminho:['legado','acl','app'],code:'class CoreLegadoAcl implements LimitesExternos {\n  public LimiteDiario limiteDe(ContaId id) {\n    RegistroCore r = client.buscar(id.valor());\n    if (r.sit() == \'B\') throw new ContaEncerradaNoCore(id);\n    return new LimiteDiario(Dinheiro.deCentavos(r.lim(), BRL));\n  }\n}',hl:[3,4]},
  {t:'Rejeite o desconhecido',d:'Código novo do legado (SIT=X) não vira default silencioso: a ACL falha, registra e alerta. Teste de contrato com exemplos reais do legado protege a tradução (lab 06).',foco:['acl']}]}],

cenarios:[
 Q('Modelo anêmico: o batch de tarifas faz <code>setSaldo(saldo - 250)</code> com saldo R$ 200. O que acontece?',['A regra do service barra','Saldo vai a R$ -50 e ninguém barra','O banco recusa por constraint','O JPA lança exceção'],1,
  'A regra mora no TransferenciaService, e o batch não passa por ele. Um CHECK no banco ajudaria como defesa em profundidade, mas não conhece regras como limite contratado.',
  {titulo:'Setter público',situacao:'Invariante no service, batch ligado escrevendo pelo setter.',skill:'agregado',setup:{invRaiz:false},rotulo:'modelo anêmico',
   ate:P=>(P.s.neg||0)>=1,tempo:12,resultado:P=>`${P.s.neg||0} saldo(s) negativo(s) gravados pelo batch; saldo atual R$ ${P.s.saldo}.`,
   erros:['Achar que “ninguém vai chamar o setter”: o próximo time chama.','Duplicar a regra no batch: agora são duas regras para manter em sincronia.']}),
 Q('Raiz protegendo a regra, mas <b>sem @Version</b>. Dois débitos de R$ 70 chegam juntos com saldo R$ 240. Resultado?',['Um é barrado','Os dois passam e o saldo fica R$ 100','Os dois passam e o saldo fica R$ 170','Deadlock'],2,
  'Cada transação carregou sua cópia com R$ 240, aplicou a regra e gravou R$ 170. A regra está certa; a fronteira de consistência não foi respeitada na gravação.',
  {titulo:'Lost update',situacao:'Par concorrente na mesma conta, sem versão otimista.',skill:'concorrencia',setup:{versao:false},rotulo:'sem @Version',
   ate:P=>(P.s.lost||0)>=1,tempo:10,resultado:P=>`${P.s.lost||0} lost update(s): ${P.c.debOk||0} débitos aprovados, saldo R$ ${P.s.saldo}.`,
   erros:['Achar que @Transactional resolve: READ COMMITTED não impede lost update.','Achar que synchronized resolve: há várias instâncias do app.']}),
 Q('Com @Version, o mesmo par concorrente. O que o palco mostra?',['Um conflito de versão, retry e os dois débitos aplicados em sequência','Os dois falham','Saldo negativo','Nada muda'],0,
  'O segundo UPDATE encontra a versão nova, falha, recarrega e reaplica a regra com saldo R$ 170 → R$ 100. Conflito é sinal saudável aqui; o custo é a retentativa.',
  {titulo:'Conflito saudável',situacao:'Mesmo par, agora com versão otimista.',skill:'concorrencia',antes:{versao:false},setup:{versao:true},rotulo:'@Version ligado',
   ate:P=>(P.c.conflitos||0)>=1,tempo:10,resultado:P=>`${P.c.conflitos||0} conflito(s), ${P.s.lost||0} lost update(s).`,
   erros:['Tratar OptimisticLockException como erro 500.','Fazer retry infinito: em agregado quente, vira tempestade.']}),
 Q('O câmbio manda débito de 20 USD e o valor é um <code>long</code>. E se for <code>Dinheiro(valor, moeda)</code>?',['Os dois debitam R$ 20','long debita R$ 20 em silêncio; Dinheiro recusa por moeda diferente','Os dois recusam','Dinheiro converte automaticamente'],1,
  'O VO torna o estado inválido irrepresentável. Converter é decisão de outro contexto, com cotação e data, não um efeito colateral da soma.',
  {titulo:'Moeda misturada',situacao:'Débito em USD chegando a uma conta BRL.',skill:'vo',setup:{vo:false},rotulo:'valor como long',
   ate:P=>(P.s.moeda||0)>=1,tempo:10,resultado:P=>`${P.s.moeda||0} débito(s) em USD subtraídos como reais.`,
   erros:['Achar que basta um campo “moeda” ao lado do long: nada obriga a conferir.','Fazer conversão automática dentro do VO.']}),
 Q('Evento publicado dentro do método e um par concorrente com @Version. O que Fraude recebe?',['Só eventos de débitos gravados','Um evento a mais, da tentativa que perdeu o conflito','Nenhum evento','Eventos duplicados de todos os débitos'],1,
  'A tentativa que falhou já tinha publicado. Publicar após o commit (e, para fora do processo, via outbox) garante que o evento descreve um fato.',
  {titulo:'Evento fantasma',situacao:'Eventos publicados na hora, com conflitos de versão acontecendo.',skill:'eventos',setup:{evtApos:false},rotulo:'evento na hora',
   ate:P=>(P.c.fantasmas||0)>=1,tempo:10,resultado:P=>`${P.c.fantasmas||0} evento(s) fantasma em ${P.s.ev} eventos recebidos por Fraude.`,
   erros:['Achar que o consumidor “ignora se não achar”: Fraude pode bloquear um cliente por um débito inexistente.','Achar que AFTER_COMMIT dispensa outbox para eventos externos.']}),
 Q('Sem ACL, o core legado manda <code>LIM=15000</code>. Qual o efeito no domínio?',['Nenhum','Limite lido como R$ 15.000 em vez de R$ 150,00','O app rejeita','O legado converte sozinho'],1,
  'Sem tradução, a unidade e o vocabulário do legado vazam para o modelo. A ACL é o lugar de dizer “centavos → Dinheiro” e “SIT=B → encerrada”.',
  {titulo:'Legado sem tradução',situacao:'Sincronização de limite a cada 8 s, sem ACL.',skill:'acl',setup:{acl:false},rotulo:'sem ACL',
   ate:P=>(P.c.acl||0)>=1,tempo:10,resultado:P=>`${P.c.acl||0} sincronização(ões) com conceito vazado.`,
   erros:['Copiar o enum do legado para o domínio “para facilitar”.','Pôr a tradução espalhada em cada caso de uso.']}),
 Q('Tudo ligado por dois ciclos completos. O que os contadores mostram?',['Zero violações e vários comandos barrados (USD, tarifa pendente, débito grande)','Zero barrados: modelo saudável não recusa nada','Algumas violações inevitáveis por concorrência','Saldo negativo controlado'],0,
  'O ciclo é determinístico: 270, 240, 170→100 (com conflito e retry), USD recusado, 200, tarifa vira pendente, débito de R$ 500 barrado, 300. Barrar é a regra funcionando; violação é a regra sendo pulada.',
  {titulo:'Modelo saudável',situacao:'Todas as proteções ligadas.',skill:'agregado',setup:{},rotulo:'saudável',
   ate:P=>P.s.i>=17,tempo:22,resultado:P=>`${P.c.viol||0} violação(ões); ${P.c.negados||0} barrados pela regra; ${P.c.conflitos||0} conflito(s) resolvidos.`,
   erros:['Ler “barrados” como falha: é a invariante sendo preservada.']})],

skills:[
 {id:'acl',nome:'Linguagem ubíqua, contextos e ACL',curto:'Contextos/ACL',
  main:Q('O legado usa SIT=B para “baixada”. No seu contexto, “bloqueada” é um estado temporário. Onde o significado é traduzido?',['No controller','Na ACL, na fronteira com o legado','No banco, com uma view','Em cada caso de uso'],1,'A ACL protege o modelo: o vocabulário estrangeiro morre na fronteira.',
   {setup:{acl:false},rotulo:'sem ACL',ate:P=>(P.c.acl||0)>=1,tempo:10,resultado:P=>`${P.c.acl||0} conceito(s) vazados.`}),
  nar:Q('Bounded Context é…',['um microsserviço','uma fronteira onde um modelo e sua linguagem são consistentes','uma tabela','um pacote Java'],1,'Fronteira de modelo; o deploy é outra decisão.'),
  devil:Q('“ACL é burocracia: é só usar o DTO do legado direto, todo mundo conhece.” Concorda?',['Sim, menos código','Não: o modelo do legado muda por motivos dele, e cada uso direto espalha a semântica errada pelo seu domínio','Sim, desde que tenha teste'],1,'A ACL concentra a tradução num ponto testável; sem ela, cada mudança do legado vira caça ao tesouro.'),
  explica:'<b>Linguagem ubíqua</b> vale dentro de um <b>bounded context</b>. Quando dois contextos têm modelos diferentes, você escolhe a relação (conformista, shared kernel, ACL…). Com legado estranho ou instável, a <b>ACL</b> traduz na fronteira: unidade (centavos → Dinheiro), códigos (SIT=B → Encerrada) e rejeita o desconhecido.',
  reteste:Q('O legado começa a mandar SIT=X (novo). O que a ACL deve fazer?',['Tratar como ativa','Falhar explicitamente e alertar','Ignorar o campo'],1,'Default silencioso cria estado inválido.'),
  tarefa:{texto:'O limite do legado está entrando cru. Faça <b>2 sincronizações seguidas</b> chegarem traduzidas ao domínio.',setup:{acl:false},check:P=>P.s.aclStreak>=2,
   dica:'Onde a palavra do outro sistema deveria virar a sua?',ok:'Duas sincronizações traduzidas: LIM em centavos vira Dinheiro e o modelo interno não aprendeu a língua do legado.'}},
 {id:'vo',nome:'Value Objects e estados irrepresentáveis',curto:'Value Object',
  main:Q('Débito de 20 USD numa conta BRL com valor em <code>long</code>. O que o palco mostra?',['Recusa','Débito aplicado como R$ 20 (violação)','Conversão automática'],1,'Com long, nada impede somar moedas diferentes.',
   {setup:{vo:false},rotulo:'long solto',ate:P=>(P.s.moeda||0)>=1,tempo:10,resultado:P=>`${P.s.moeda||0} violação(ões) de moeda.`}),
  nar:Q('Qual destes é um Value Object?',['Conta com ContaId','Dinheiro(valor, moeda)','ContaRepository','TransferenciaService'],1,'Sem identidade, igualdade por valor, imutável.'),
  devil:Q('“VO é só um wrapper, deixa o código verboso. Valide no service.” Concorda?',['Sim','Não: validação no service vale para um caminho; o VO vale para todo lugar onde o tipo é usado, inclusive em compilação','Depende do framework'],1,'O VO move a validação para a construção do tipo.'),
  explica:'Um <b>Value Object</b> é definido pelos valores, imutável e válido desde o construtor. <code>Dinheiro</code> carrega moeda e escala; operações entre moedas diferentes falham. Use VO onde há regra no valor (dinheiro, CPF, período); evite VO para tudo.',
  reteste:Q('Dois Dinheiro(10.00, BRL) são…',['iguais','diferentes, objetos distintos','iguais só se mesma referência'],0,'Igualdade por valor; records já fazem isso.'),
  tarefa:{texto:'Faça o sistema <b>recusar 2 débitos em USD seguidos</b> sem desligar o canal de câmbio.',setup:{vo:false},restricao:c=>c.ops>0,check:P=>P.s.moedaStreak>=2,
   dica:'O problema não é o câmbio mandar USD; é o tipo do valor aceitar qualquer coisa.',ok:'O tipo Dinheiro tornou a mistura de moedas irrepresentável: a conta BRL recusa USD.'}},
 {id:'agregado',nome:'Agregado, raiz e invariantes',curto:'Agregado',
  main:Q('Batch faz setSaldo(saldo − 250) com saldo R$ 200 no modelo anêmico. Resultado?',['Barrado','Saldo negativo gravado','Exceção de JPA'],1,'O setter pula a regra que mora no service.',
   {setup:{invRaiz:false},rotulo:'anêmico',ate:P=>(P.s.neg||0)>=1,tempo:12,resultado:P=>`${P.s.neg||0} saldo(s) negativo(s).`}),
  nar:Q('Quem pode alterar um objeto interno do agregado?',['Qualquer service','Só a raiz, por métodos com nome de negócio','O repositório'],1,'Acesso de fora só pela raiz.'),
  devil:Q('“Coloque Cliente como raiz com todas as contas: fica mais consistente.” Bom?',['Sim, sempre','Não necessariamente: cada débito disputa a versão do cliente; só vale se a invariante realmente cruzar as contas e precisar ser imediata','Sim, desde que use cache'],1,'Agregado é fronteira de consistência transacional; maior = mais conflito.'),
  explica:'O <b>agregado</b> é a unidade de consistência: a <b>raiz</b> expõe métodos de negócio (<code>debitar</code>, <code>cobrarTarifa</code>) e garante as <b>invariantes</b> no fim da transação. Sem setters públicos, qualquer caminho (app, batch, fila) passa pela mesma regra. Prefira agregados pequenos e referência por ID entre eles.',
  reteste:Q('Uma regra cruza dois agregados e tolera minutos de atraso. Estratégia típica?',['Juntar num agregado','Evento + verificação eventual + compensação','Lock distribuído global'],1,'Consistência eventual entre agregados.'),
  tarefa:{texto:'O batch está gravando saldo negativo. Faça <b>2 execuções seguidas do batch</b> preservarem a invariante, sem desligá-lo.',setup:{invRaiz:false},restricao:c=>c.batch,check:P=>P.s.batchStreak>=2,
   dica:'Por onde o batch altera a conta? Ele deveria conhecer a regra?',ok:'O batch agora chama a raiz: a tarifa sem saldo vira cobrança pendente, e a invariante vale para todos os caminhos.'}},
 {id:'concorrencia',nome:'Fronteira de consistência e concorrência',curto:'Concorrência',
  main:Q('Sem @Version, dois débitos de R$ 70 sobre R$ 240. Saldo final?',['R$ 100','R$ 170','R$ 240'],1,'Lost update: o último a gravar vence.',
   {setup:{versao:false},rotulo:'sem versão',ate:P=>(P.s.lost||0)>=1,tempo:10,resultado:P=>`Saldo R$ ${P.s.saldo}; ${P.s.lost||0} lost update(s).`}),
  nar:Q('@Transactional com READ COMMITTED impede lost update nesse fluxo carregar → alterar → salvar?',['Sim','Não','Só no Postgres'],1,'Sem versão ou lock, a segunda gravação sobrescreve.'),
  devil:Q('“Conflito de versão é erro, desligue @Version para não incomodar o cliente.” Concorda?',['Sim','Não: o conflito é a detecção de que a regra foi avaliada sobre um estado velho; trate com retry limitado ou 409','Só em horário de pico'],1,'Desligar a versão troca um erro visível por perda silenciosa.'),
  explica:'Um agregado só é fronteira de consistência se a gravação confere que o estado lido ainda é o atual. <b>@Version</b> (otimista) faz <code>UPDATE … WHERE versao=?</code>: conflito → <code>OptimisticLockException</code> → recarrega e reaplica. Pessimista (<code>FOR UPDATE</code>) serializa antes. Escolha pela contenção esperada (lab 16).',
  reteste:Q('Agregado muito disputado com retries frequentes. Primeira hipótese?',['Aumentar retries','Fronteira grande demais ou hotspot; revisar o desenho ou usar lock pessimista','Desligar a versão'],1,'Conflito alto é sinal de desenho.'),
  tarefa:{texto:'Dois débitos concorrentes estão gerando lost update. Faça <b>2 pares concorrentes</b> serem detectados e resolvidos sem perda.',setup:{versao:false},check:P=>P.s.parStreak>=2,
   dica:'A segunda gravação precisa perceber que o que ela leu ficou velho.',ok:'Cada par gerou conflito detectado e retry com a regra reaplicada: nenhum débito sumiu.'}},
 {id:'eventos',nome:'Domain events depois do commit',curto:'Eventos',
  main:Q('Evento publicado dentro do método, com conflitos acontecendo. O que chega à Fraude?',['Só fatos','Eventos de débitos que não foram gravados','Nada'],1,'A tentativa perdedora já tinha publicado.',
   {setup:{evtApos:false},rotulo:'evento na hora',ate:P=>(P.c.fantasmas||0)>=1,tempo:10,resultado:P=>`${P.c.fantasmas||0} evento(s) fantasma.`}),
  nar:Q('Um domain event descreve…',['uma intenção','um fato que já aconteceu no domínio','um comando para outro serviço'],1,'Nome no passado, publicado só quando é verdade.'),
  devil:Q('“Com AFTER_COMMIT, nunca perco evento.” Correto?',['Sim','Não: se o processo cair entre o commit e o envio, perde. Para sair do processo, outbox na mesma transação','Sim, se usar Kafka'],1,'AFTER_COMMIT evita fantasmas; outbox evita perdas.'),
  explica:'O agregado <b>registra</b> o evento; a publicação acontece <b>depois do commit</b>. Fantasma (evento sem fato) vem de publicar cedo; perda vem de publicar fora da transação sem outbox. Para consumidores em outros contextos, o evento é contrato: versione e não vaze o modelo interno.',
  reteste:Q('Onde gravar o evento para garantir que ele sai se o débito foi gravado?',['Num log de aplicação','Na tabela outbox, na mesma transação','Num cache'],1,'Mesma transação = atomicidade local.'),
  tarefa:{texto:'Fraude está recebendo eventos de débitos que nunca aconteceram. Faça <b>2 conflitos de versão</b> ocorrerem <b>sem nenhum evento fantasma</b>.',setup:{evtApos:false},check:P=>P.s.evtStreak>=2,
   dica:'Os conflitos são saudáveis; o problema é quando o fato é anunciado.',ok:'Os eventos agora só saem para transações confirmadas: o conflito acontece e ninguém fora fica sabendo de um débito que não existe.'}}],

diagnostico:[
 Q('Onde deve morar a regra “saldo não fica abaixo do limite”?',['No controller','No application service','Na raiz do agregado Conta','No banco, só por trigger','Não sei'],2,'',{skill:'agregado'}),
 Q('Dinheiro(10, BRL) e Dinheiro(10, BRL) criados em lugares diferentes são…',['diferentes','iguais','depende do equals do Hibernate','Não sei'],1,'',{skill:'vo'}),
 Q('Sem versão nem lock, duas transações alteram a mesma conta. Risco principal?',['Deadlock','Lost update','Phantom read','Não sei'],1,'',{skill:'concorrencia'}),
 Q('Quando publicar DebitoRealizado para outros contextos?',['Antes de validar','Dentro do método debitar','Após o commit, de preferência via outbox','Não sei'],2,'',{skill:'eventos'}),
 Q('O core legado usa códigos de uma letra. O que protege o seu modelo?',['Copiar o enum','Anti-Corruption Layer','Um comentário no código','Não sei'],1,'',{skill:'acl'})],

final:{pergunta:Q('Tudo desligado. Qual proteção resolve o lost update dos débitos concorrentes?',['Value Object Dinheiro','@Version na raiz','ACL','Evento após commit'],1,'Lost update é concorrência na gravação: precisa de versão (ou lock). As outras proteções resolvem outras falhas.',
  {setup:{invRaiz:false,versao:false,vo:false,evtApos:false,acl:false},rotulo:'modelo em pane',tempo:4}),
 tarefa:{texto:'Recupere o modelo: <b>últimos 8 comandos sem violação</b>, batch passando pela raiz, <b>2 pares concorrentes</b> resolvidos, <b>2 débitos em USD recusados</b>, <b>nenhum evento fantasma recente</b> e <b>2 sincronizações traduzidas</b>.',
  setup:{invRaiz:false,versao:false,vo:false,evtApos:false,acl:false},restricao:c=>c.batch&&c.ops>0,
  check:P=>{const w=(P.w.ops||[]).slice(-8);return w.length>=8&&!w.includes('fail')&&P.s.batchStreak>=2&&P.s.parStreak>=2&&P.s.evtStreak>=2&&P.s.moedaStreak>=2&&P.s.aclStreak>=2},
  dica:'Cada contador vermelho aponta uma fronteira diferente: caminho de escrita, gravação concorrente, tipo do valor, momento do evento, tradução do legado.',
  ok:'Modelo recuperado: invariantes na raiz, versão na gravação, Dinheiro como tipo, eventos só de fatos e o legado traduzido na fronteira.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos, domínio fictício)',blocos:[{tipo:'percurso',intro:'Situações inventadas para treinar a decisão; não descrevem incidentes reais.',itens:[
  {nome:'Caso 1 · Tarifa no batch',resumo:'Simples',passos:[{fase:'Contexto',d:'Time de tarifas escreve um batch noturno que debita pacotes de serviço.'},{fase:'Problema',d:'O batch usa setSaldo e grava saldo negativo em contas sem limite.'},{fase:'Decisão',d:'Remover setter; criar conta.cobrarTarifa(valor) que, sem saldo, registra TarifaPendente.'},{fase:'Alternativa',d:'Duplicar a regra no batch: rejeitada (duas fontes de verdade).'}],fim:'Invariante vale para todos os caminhos; tarifa pendente vira conceito explícito.',risco:'Esquecer outros caminhos “administrativos” que ainda usam SQL direto.'},
  {nome:'Caso 2 · Limite diário de Pix',resumo:'Profissional',passos:[{fase:'Contexto',d:'Regra (fictícia): R$ 1.000 por noite somando todas as contas do cliente.'},{fase:'Opção A',d:'Agregado Cliente com todas as contas: consistência imediata, mas todo débito do cliente disputa a mesma versão.'},{fase:'Opção B',d:'Agregado LimiteNoturno(clienteId, data) com reserva: cada Pix reserva antes de debitar; débito falhou → libera.'},{fase:'Decisão',d:'B: invariante imediata no agregado certo, com contenção só entre Pix do mesmo cliente à noite.'}],fim:'Fronteira desenhada pela invariante, não pela hierarquia de dados.',risco:'Reserva sem expiração vira limite preso; precisa de TTL e reconciliação.'},
  {nome:'Caso 3 · Migrando do core legado',resumo:'Complexo',passos:[{fase:'Contexto',d:'Novo contexto Conta Corrente convive 18 meses com o core legado (fictício).'},{fase:'Restrição',d:'Legado é fonte de verdade de limites; novo sistema é de débitos digitais.'},{fase:'Decisão',d:'ACL de leitura para limites; eventos do novo contexto traduzidos de volta para o legado por outro adaptador; strangler por produto.'},{fase:'Teste',d:'Contrato com amostras reais anonimizadas do legado; alerta para códigos desconhecidos.'}],fim:'Dois modelos coexistem sem contaminação.',risco:'ACL virar “segundo legado”: mantenha-a fina e coberta por testes.'}]}]},
 {tipo:'tabela',titulo:'Erros frequentes e antipadrões',head:['Antipadrão','Sintoma','Correção'],rows:[
  ['Modelo anêmico com regra no service','Regra duplicada em batch/consumer','Métodos de negócio na raiz; sem setters públicos'],
  ['Agregado gigante','Conflitos de versão crescendo com volume','Fronteira menor; referência por ID'],
  ['Repositório por tabela','Itens alterados por fora da raiz','Um repositório por agregado'],
  ['Evento com a entidade JPA inteira','Consumidores acoplados ao modelo interno','Evento com dados mínimos e versionado'],
  ['DDD em CRUD','Camadas vazias, VO sem regra','Transaction script onde não há domínio']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Linguagem ubíqua · Entity × Value Object · Invariante'],
  ['Dependentes','Agregado e raiz · Repository por agregado · Domain Service × Application Service'],
  ['Avançados','Fronteira de consistência + @Version · Domain events + outbox · ACL e context mapping'],
  ['Próximos labs','11 Design de APIs · 16 Concorrência e locks · 17 Ledger · 25 Sagas e Outbox · 26 CQRS/Event Sourcing']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Desenhe os agregados de um empréstimo consignado (fictício): contrato, parcelas, averbação. Onde fica “soma das parcelas = valor financiado + juros”?',partes:[['Uma resposta possível.','Contrato como raiz com as parcelas dentro (invariante interna e imediata). Averbação é outro agregado/contexto, ligado por ID e eventos (ContratoAssinado → averbar).']]},
  {q:'Quando você NÃO usaria DDD tático num serviço novo?',partes:[['Uma resposta possível.','Quando é CRUD de parâmetros, BFF de agregação ou integração sem regra própria. O custo de modelar não volta.','mid']]}]},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:[
  'Eric Evans, <i>Domain-Driven Design</i> (2003) e '+lnk('DDD Reference (2015)','https://www.domainlanguage.com/ddd/reference/'),
  'Vaughn Vernon, '+lnk('Effective Aggregate Design (partes I–III)','https://www.dddcommunity.org/library/vernon_2011/'),
  lnk('Spring Data: publicação de eventos a partir de agregados','https://docs.spring.io/spring-data/commons/reference/repositories/core-domain-events.html'),
  lnk('Spring: @TransactionalEventListener','https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html'),
  lnk('Hibernate ORM: embeddables e records','https://docs.jboss.org/hibernate/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#embeddable-instantiator'),
  'Martin Fowler, '+lnk('Anemic Domain Model','https://martinfowler.com/bliki/AnemicDomainModel.html')]}]
};
})();
