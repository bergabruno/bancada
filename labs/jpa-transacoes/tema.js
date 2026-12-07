/* Tema: JPA e transações — contexto de persistência, flush, lazy/N+1, isolamento, locks, Flyway. Só conteúdo. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});
const fora=c=>c.flyway&&c.editou;
const lazySql=c=>c.joinFetch?0:c.batch>0?Math.ceil(c.n/c.batch):c.n;
/* ---------- simulação ----------
 Leitura: GET /contratos (página com n contratos, cada um com parcelas LAZY).
 Escrita: dois escritores debitam a margem do mesmo cliente (ler → calcular → gravar). */
function leitura(P){const c=P.cfg,s=P.s;if(fora(c))return;
 const lz=lazySql(c);let k,sql=1;P.count('leit');
 P.send('cli','svc','ok',()=>{P.send('svc','tx','mid');P.send('svc','pc','ok',()=>P.send('pc','db','ok'))});
 if(c.joinFetch){k='ok'}
 else if(c.dto){sql+=lz;k=sql<=3?'ok':'mid';for(let i=0;i<Math.min(lz,5);i++)setTimeout(()=>P.send('pc','db','mid'),200+i*120)}
 else if(c.osiv){sql+=lz;P.count('foraTx',lz);k='mid';P.send('svc','view','mid',()=>{for(let i=0;i<Math.min(lz,5);i++)setTimeout(()=>P.send('view','pc','mid',()=>P.send('pc','db','mid')),i*120)})}
 else{k='fail';P.count('lie');P.send('svc','view','fail');P.log('LazyInitializationException',{})}
 if(k!=='fail'){s.lastSql=sql;s.sqlTot+=sql;P.count('sql',sql)}
 P.win('req',k)}
function escrita(P){const c=P.cfg,s=P.s;if(fora(c))return;
 const w=(s.w=1-s.w)?'w1':'w2';const col=P.rand()<Math.min(.85,c.conc*.14);let k='ok';P.count('esc');
 if(c.pessimista){if(col){P.count('espera');k='mid'}P.send(w,'lock',col?'mid':'ok',()=>P.send('lock','db','ok'))}
 else if(col&&c.version){P.count('otim');if(c.retry){k='mid';P.send(w,'lock','fail',()=>P.send(w,'lock','ok',()=>P.send('lock','db','ok'),{ring:true}))}else{k='fail';P.count('e409');P.send(w,'lock','fail')}}
 else if(col){P.count('lost');k='fail';P.log('lost-update',{});P.send(w,'lock','ok',()=>P.send('lock','db','fail'))}
 else P.send(w,'lock','ok',()=>P.send('lock','db','ok'));
 P.win('esc',k)}

const palco={
 nodes:[
  {id:'cli',label:'GET',x:.1,y:.16},{id:'svc',label:'Service',x:.36,y:.16},{id:'pc',label:'Contexto',x:.62,y:.16},{id:'db',label:'Banco',x:.88,y:.16},
  {id:'view',label:'Jackson',x:.1,y:.5},{id:'tx',label:'Transação',x:.36,y:.5},{id:'lock',label:'Lock',x:.62,y:.5},{id:'fly',label:'Flyway',x:.88,y:.5},
  {id:'w1',label:'Débito A',x:.1,y:.84},{id:'w2',label:'Débito B',x:.36,y:.84}],
 edges:[{from:'cli',to:'svc'},{from:'svc',to:'pc'},{from:'pc',to:'db'},{from:'svc',to:'tx',dash:true},{from:'svc',to:'view'},
  {from:'view',to:'pc',dash:true,show:c=>c.osiv&&!c.joinFetch&&!c.dto},{from:'w1',to:'lock'},{from:'w2',to:'lock'},{from:'lock',to:'db'},{from:'fly',to:'db'}],
 defaults:{rps:2,n:20,joinFetch:false,batch:0,dto:false,osiv:true,conc:0,version:false,pessimista:false,retry:false,flyway:true,editou:false},
 controls:[
  {type:'range',key:'rps',label:'Listagens por segundo',min:0,max:6},
  {type:'range',key:'n',label:'Contratos por página',min:1,max:50},
  {type:'range',key:'batch',label:'default_batch_fetch_size',min:0,max:50,step:5,fmt:v=>v?String(v):'desligado'},
  {type:'range',key:'conc',label:'Débitos simultâneos (por s)',min:0,max:6},
  {type:'toggle',key:'joinFetch',label:'Consulta',onTxt:'JOIN FETCH / entity graph',offTxt:'findAll() lazy'},
  {type:'toggle',key:'dto',label:'Mapeia DTO dentro da transação'},
  {type:'toggle',key:'osiv',label:'spring.jpa.open-in-view'},
  {type:'toggle',key:'version',label:'@Version (otimista)'},
  {type:'toggle',key:'retry',label:'Retry em conflito'},
  {type:'toggle',key:'pessimista',label:'SELECT … FOR UPDATE'},
  {type:'toggle',key:'flyway',label:'Schema',onTxt:'Flyway',offTxt:'ddl-auto=update'},
  {type:'toggle',key:'editou',label:'Mudança de schema',onTxt:'editar V3 já aplicada',offTxt:'nova V4'}],
 presets:[
  {label:'Padrão do Boot (lazy + OSIV)',cfg:{}},
  {label:'Desligar OSIV',cfg:{osiv:false}},
  {label:'Página de 50: N+1',cfg:{n:50}},
  {label:'Débitos sem lock',cfg:{conc:5,rps:0}},
  {label:'@Version sem retry',cfg:{conc:5,rps:0,version:true}},
  {label:'Editar migration aplicada',cfg:{editou:true}}],
 counters:[
  {key:'sqlC',label:'SQL por listagem',get:P=>P.s.lastSql?String(P.s.lastSql):'—',dep:['sql','leit']},
  {key:'lie',label:'LazyInitialization',tone:'fail'},
  {key:'foraTx',label:'SQL fora da tx',tone:'mid'},
  {key:'lost',label:'Lost updates',tone:'fail'},
  {key:'confC',label:'Conflitos',get:P=>(P.c.otim||0)+' otim. · '+(P.c.e409||0)+' 409 · '+(P.c.espera||0)+' esperas',dep:['otim','e409','espera'],tone:'mid'},
  {key:'appC',label:'App',get:P=>fora(P.cfg)?'não subiu':'no ar',dep:['leit','esc']}],
 windows:[{key:'req',label:'Listagens',size:10},{key:'esc',label:'Débitos',size:10}],
 legend:[['ok','correto e eficiente'],['mid','correto com custo (N+1, espera, retry)'],['fail','erro ou dado errado'],['mute','fora do ar']],
 configNome:'application.yml + repositório (simulação)',
 init(P){return {lastSql:0,sqlTot:0,w:0}},
 tick(P){const c=P.cfg;if(c.rps>0)P.every('r',1/c.rps,()=>leitura(P));if(c.conc>0)P.every('w',1/c.conc,()=>escrita(P))},
 paint(P){const c=P.cfg,s=P.s,f=fora(c);
  P.node('fly',{st:f?'alert':c.flyway?'on':'mid',sub:f?'checksum V3!':c.flyway?'validate ok':'ddl-auto'});
  P.node('cli',{st:f?'off':'on',sub:c.rps+'/s'});
  P.node('svc',{st:f?'off':'on',sub:c.dto?'→ DTO':'→ entidade'});
  P.node('pc',{st:f?'off':'on',sub:c.n+' contratos'});
  P.node('db',{st:f?'off':P.c.lost?'alert':'on',sub:s.lastSql?s.lastSql+' SQL/req':'—'});
  P.node('view',{st:(P.c.lie||0)?'alert':c.osiv&&!c.joinFetch&&!c.dto?'mid':'idle',sub:c.osiv?'OSIV ligado':'OSIV off'});
  P.node('tx',{st:f?'off':'on',sub:'READ COMMITTED'});
  P.node('lock',{st:c.pessimista?'mid':c.version?'on':'off',sub:c.pessimista?'FOR UPDATE':c.version?'@Version'+(c.retry?'+retry':''):'nenhum'});
  P.node('w1',{st:c.conc?'on':'idle',sub:'lê → grava'});P.node('w2',{st:c.conc?'on':'idle',sub:'lê → grava'})},
 configText(c){return [
  '# application.yml (simulação didática)',
  'spring.jpa:',
  '  open-in-view: '+c.osiv+(c.osiv?'      # padrão; Boot avisa no log':''),
  '  properties.hibernate.default_batch_fetch_size: '+(c.batch||'# não definido'),
  'spring.flyway.enabled: '+c.flyway,
  'spring.jpa.hibernate.ddl-auto: '+(c.flyway?'validate':'update'),
  '# migrations: '+(c.editou?'V3__parcelas.sql EDITADA depois de aplicada':'V4__indice_parcelas.sql nova'),
  '// ContratoRepository',
  (c.joinFetch?'@Query("select c from Contrato c join fetch c.parcelas")':'// findAll(): parcelas @OneToMany(fetch = LAZY)'),
  'List<Contrato> listar(Pageable p);',
  '// Margem.java',
  (c.version?'@Version private long versao;':'// sem @Version'),
  (c.pessimista?'@Lock(PESSIMISTIC_WRITE) Optional<Margem> findByCpf(String cpf);':'Optional<Margem> findByCpf(String cpf);'),
  (c.retry?'@Retryable(includes = OptimisticLockingFailureException.class)':'// sem retry'),
  '# carga: '+c.rps+' listagens/s de '+c.n+' contratos, '+c.conc+' débitos/s'].join('\n')},
 leitura(P){const c=P.cfg,t=[];
  if(fora(c))return 'O app <b>não subiu</b>: a V3 já aplicada foi editada e o checksum não bate com o <code>flyway_schema_history</code>. Crie uma V4.';
  t.push(c.joinFetch?'Listagem em <b>1 SQL</b> com JOIN FETCH.':`Listagem em <b>${1+lazySql(c)} SQL</b>: 1 para contratos + ${lazySql(c)} para parcelas${c.batch?' (em lotes de '+c.batch+')':' (N+1)'}.`);
  if(!c.joinFetch&&!c.dto)t.push(c.osiv?'As parcelas são carregadas <b>durante a serialização</b>, fora da transação, segurando a conexão (OSIV).':'Sem OSIV, acessar parcelas na serialização lança <b>LazyInitializationException</b>.');
  if(P.c.lost)t.push(`<b>${P.c.lost}</b> lost update(s): dois débitos leram o mesmo saldo e o segundo gravou por cima.`);
  if(P.c.e409)t.push(`<b>${P.c.e409}</b> débito(s) recusado(s) com OptimisticLockException sem retry.`);
  if(P.c.espera)t.push(`<b>${P.c.espera}</b> débito(s) esperaram o lock de linha.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Contexto de persistência','O “mapa” de entidades gerenciadas pela EntityManager durante a transação (cache de primeiro nível).','Cada linha carregada vira uma instância única por id; buscar de novo devolve a mesma, sem SQL. No fim, o Hibernate compara o estado atual com o snapshot (dirty checking) e gera os UPDATEs.','Uma mesa de trabalho: o que está sobre ela é rastreado; ao fechar o expediente, tudo que mudou é arquivado.','<code>margem.debitar(100)</code> sem <code>save()</code> gera UPDATE no commit.'],
 ['Estados da entidade','Transient (new), managed (no contexto), detached (contexto fechado), removed.','<code>merge()</code> copia um detached para um managed. No Hibernate 7 (Boot 4) não dá mais para reassociar detached com update/lock antigos: use merge ou recarregue.','Visitante sem crachá, com crachá, que saiu do prédio, com saída agendada.','Entidade vinda de um cache ou de outra requisição é detached.'],
 ['Flush','Momento em que o Hibernate envia ao banco os SQL pendentes.','FlushMode AUTO: antes do commit e antes de consultas que possam ser afetadas. Flush não é commit: os dados ainda podem sofrer rollback. <code>saveAndFlush</code> só antecipa o envio (útil para pegar violação de constraint cedo).','Enviar o rascunho ao cartório não é registrar a escritura.','Violação de unique aparecendo só no commit, longe da linha que causou.'],
 ['Lazy × Eager','Quando a associação é carregada: no acesso (lazy) ou junto (eager).','@ManyToOne/@OneToOne são EAGER por padrão na JPA; coleções são LAZY. Regra prática: tudo LAZY e busque explicitamente o que cada caso de uso precisa (JOIN FETCH, entity graph, DTO).','Pedir o prato principal e só pedir a sobremesa se for comer.','EAGER em @ManyToOne em toda entidade vira dezenas de joins ou selects em cascata.'],
 ['N+1','1 consulta para a lista + 1 para cada item ao acessar uma associação lazy.','Invisível em teste com 3 linhas, caro em produção com 50 por página. Soluções: JOIN FETCH / @EntityGraph, default_batch_fetch_size (IN em lotes), projeção DTO.','Ir ao mercado 51 vezes para comprar 50 itens.','Listagem de contratos acessando parcelas no mapper.'],
 ['Open Session in View','Mantém o contexto aberto até a resposta ser renderizada (padrão ligado no Boot, com aviso no log).','Esconde LazyInitializationException, mas gera SQL fora da transação e segura a conexão durante a serialização. Muitos times desligam e buscam o necessário explicitamente.','Deixar a cozinha aberta enquanto o garçom serve: cada pedido extra volta à cozinha.','<code>spring.jpa.open-in-view=false</code>.'],
 ['Isolamento e anomalias','Quanto uma transação enxerga das outras.','Dirty read, non-repeatable read, phantom, lost update, write skew. Postgres e Oracle usam READ COMMITTED por padrão; ele não impede lost update em ler-calcular-gravar.','Duas pessoas editando a mesma planilha baixada.','Dois débitos concorrentes na mesma margem.'],
 ['Lock otimista','Coluna @Version; o UPDATE inclui <code>where versao = ?</code>.','Se outra transação mudou antes, 0 linhas afetadas → OptimisticLockException. Barato quando conflito é raro; exige tratar (retry ou 409).','Editar um documento e o sistema avisar “alguém salvou antes”.','<code>update margem set saldo=?, versao=8 where id=? and versao=7</code>'],
 ['Lock pessimista','SELECT … FOR UPDATE: trava a linha até o commit.','Garante ordem, mas outras esperam; cuidado com deadlock e transações longas. Use lock timeout.','Pegar a chave da sala antes de entrar.','<code>@Lock(PESSIMISTIC_WRITE)</code> no repositório.'],
 ['Flyway','Migrações versionadas (V1__, V2__…) aplicadas em ordem e registradas em flyway_schema_history com checksum.','Migration aplicada é imutável: editar quebra a validação. Mudanças vão em nova versão. Com Boot 4 use o starter <code>spring-boot-starter-flyway</code>; Postgres e Oracle pedem o módulo <code>flyway-database-*</code>.','Livro-razão: não se apaga lançamento, faz-se estorno.','V4__cria_indice_parcelas.sql em vez de editar a V3.']];

window.TEMA={
id:'jpa-transacoes',titulo:'JPA e transações',curto:'JPA e transações',alvo:4,
premissa:'Nível assumido: intermediário (usa Spring Data JPA). Estado em dez/2026: Spring Boot 4 com Hibernate ORM 7.x, Postgres/Oracle em READ COMMITTED. Contratos, margem e números são hipotéticos; o palco é simulação.',
palco,
inicio:{titulo:'O banco vê o que o contexto de persistência decide mandar',
 lead:'JPA não executa SQL quando você chama métodos: ela rastreia entidades num contexto, gera SQL no flush e depende da transação para valer. Entender esse meio do caminho explica N+1, LazyInitializationException, updates “mágicos” e lost updates.',
 pontos:[['Por que existe','Mapear objetos para tabelas sem escrever SQL repetitivo, com cache por transação e dirty checking.'],
  ['Onde dói','Consultas que se multiplicam (N+1), carregamento fora da transação (OSIV), concorrência sem lock (lost update) e schema que diverge entre ambientes.'],
  ['O que controla','Estratégia de busca por caso de uso, fronteira da transação, @Version ou lock pessimista, e Flyway como única fonte de mudança de schema.'],
  ['Estado em dez/2026','Boot 4 traz Hibernate 7 (fim do reattach de detached), starter dedicado para Flyway e auto-configuração modular.']]},
labIntro:'Mexa nos controles. O application.yml e o repositório mudam junto.',

context:[
 {titulo:'O padrão do Boot: lazy + OSIV',cfg:{},texto:'Uma listagem de 20 contratos com parcelas lazy. Parece rápido em teste. Mas cada contrato dispara uma consulta de parcelas durante a serialização, fora da transação.',olhe:'o contador SQL por listagem em 21 e “SQL fora da tx” subindo.',foco:['view','pc']},
 {titulo:'Desliga o OSIV',cfg:{osiv:false},texto:'Agora o contexto fecha no fim do service. A serialização tenta acessar parcelas não carregadas e explode.',olhe:'LazyInitializationException em vermelho.',foco:['view']},
 {titulo:'JOIN FETCH',cfg:{osiv:false,joinFetch:true},texto:'O caso de uso pede o que precisa: contratos e parcelas numa consulta. Uma ida ao banco, nada fora da transação.',olhe:'SQL por listagem = 1.',foco:['pc','db']},
 {titulo:'Dois débitos na mesma margem',cfg:{rps:0,conc:5},texto:'Dois processos leem saldo 1.000, cada um debita 300 e grava 700. O correto seria 400. READ COMMITTED não impede.',olhe:'lost updates vermelhos.',foco:['w1','w2','lock']},
 {titulo:'@Version',cfg:{rps:0,conc:5,version:true,retry:true},texto:'O segundo UPDATE não encontra a versão esperada, recebe OptimisticLockException e tenta de novo lendo o saldo novo.',olhe:'conflitos violeta com retry (anel) e zero lost updates.',foco:['lock']},
 {titulo:'Alguém editou a V3',cfg:{editou:true},texto:'Uma migration já aplicada foi alterada para “corrigir” uma coluna. O checksum não bate e o Flyway impede o app de subir.',olhe:'Flyway vermelho e tudo parado.',foco:['fly']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>JPA é a especificação; Hibernate a implementação; Spring Data JPA gera repositórios. Entre o seu código e o banco existe o <b>contexto de persistência</b>, que vive durante a transação.</p>'],
  ['Trilha de 30 minutos por dia (6 dias)','<ol><li>Contexto: as seis cenas.</li><li>Conceitos: contexto, flush, lazy.</li><li>Passos: vida de uma transação JPA.</li><li>Passos: locks e Flyway.</li><li>Cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Anomalias × isolamento (padrão SQL)',head:['Anomalia','READ UNCOMMITTED','READ COMMITTED','REPEATABLE READ','SERIALIZABLE'],rows:[['Dirty read','possível','evitada','evitada','evitada'],['Non-repeatable read','possível','possível','evitada','evitada'],['Phantom','possível','possível','possível*','evitada'],['Lost update','possível','possível','depende do banco*','evitada']],nota:'* No Postgres, REPEATABLE READ é snapshot isolation: evita phantom e aborta o segundo update concorrente (erro de serialização). Oracle não tem REPEATABLE READ; oferece READ COMMITTED e SERIALIZABLE.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[['flush × commit','Flush envia SQL; commit torna permanente.'],['save() × UPDATE','Entidade gerenciada não precisa de save(); dirty checking gera o UPDATE.'],['LAZY × N+1','Lazy não é o problema; acessar em loop sem buscar antes é.'],['@Version × lock pessimista','Otimista detecta no fim; pessimista impede no começo.'],['readOnly × somente leitura no banco','readOnly desliga flush/dirty checking; não é permissão.'],['ddl-auto × migração','ddl-auto adivinha o schema; Flyway versiona e audita.']]}],

passosCfg:{rps:1,conc:0},
passos:[
 {titulo:'Vida de uma transação JPA',passos:[
  {t:'Abre a transação',d:'@Transactional pega conexão e cria a EntityManager ligada à thread.',foco:['svc','tx'],caminho:['svc','tx'],tipo:'mid'},
  {t:'find(): SQL e snapshot',d:'A entidade vira managed; o Hibernate guarda uma cópia do estado para comparar depois.',foco:['pc','db'],caminho:['svc','pc','db']},
  {t:'find() de novo',d:'Mesmo id na mesma transação: devolve do contexto, sem SQL.',foco:['pc']},
  {t:'Altera o objeto',d:'Nenhum SQL ainda.',code:'Margem m = repo.findByCpf(cpf).orElseThrow();\nm.debitar(valor);   // sem save()',foco:['pc']},
  {t:'Flush',d:'No commit (ou antes de uma query afetada), dirty checking gera o UPDATE.',code:'→ update margem set saldo=? where id=?',foco:['pc','db'],caminho:['pc','db'],tipo:'mid'},
  {t:'Commit e fecha',d:'Contexto fechado: entidades viram detached; associações lazy não carregadas ficam inacessíveis (sem OSIV).',foco:['tx','view']}]},
 {titulo:'Do N+1 ao JOIN FETCH',passos:[
  {t:'findAll() paginado',d:'1 SQL para os contratos.',foco:['pc','db'],caminho:['svc','pc','db'],cfg:{osiv:true,joinFetch:false,batch:0}},
  {t:'Acessa parcelas em loop',d:'Cada contrato: 1 SQL. 20 contratos = 21 SQL.',foco:['view','pc'],caminho:['view','pc','db'],tipo:'mid'},
  {t:'Batch fetch',d:'IN em lotes: 20 contratos com batch 10 = 1 + 2 SQL.',code:'spring.jpa.properties.hibernate.default_batch_fetch_size=10',cfg:{batch:10},foco:['pc']},
  {t:'JOIN FETCH ou entity graph',d:'Uma consulta. Cuidado: JOIN FETCH de coleção com paginação faz o Hibernate paginar em memória (aviso HHH90003004); para páginas, pagine os ids e busque em seguida, ou use batch.',code:'@EntityGraph(attributePaths = "parcelas")\nList<Contrato> findByClienteId(Long id);',cfg:{joinFetch:true,batch:0},foco:['pc','db']}]},
 {titulo:'Concorrência: lost update e locks',passos:[
  {t:'Dois leem 1.000',d:'A e B leem a mesma linha em READ COMMITTED.',foco:['w1','w2'],caminho:['w1','lock'],cfg:{rps:0,conc:3,version:false,pessimista:false}},
  {t:'Ambos gravam 700',d:'O segundo sobrescreve o primeiro: perdeu 300.',foco:['lock','db'],caminho:['lock','db'],tipo:'fail'},
  {t:'@Version',d:'O segundo UPDATE afeta 0 linhas: exceção. Trate com retry ou 409.',code:'+ @Version private long versao;\n→ update margem set saldo=?, versao=8 where id=? and versao=7',cfg:{version:true,retry:true},foco:['lock']},
  {t:'FOR UPDATE',d:'B espera A terminar. Use timeout de lock e transações curtas.',code:'@Lock(LockModeType.PESSIMISTIC_WRITE)\n@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))\nOptional<Margem> findByCpf(String cpf);',cfg:{version:false,pessimista:true},foco:['lock']},
  {t:'Alternativa atômica',d:'Às vezes o melhor lock é um UPDATE condicional único.',code:'update margem set saldo = saldo - :v where cpf = :cpf and saldo >= :v'}]},
 {titulo:'Flyway',passos:[
  {t:'Startup',d:'Flyway roda antes do JPA: lê flyway_schema_history e aplica o que falta.',foco:['fly','db'],caminho:['fly','db'],cfg:{editou:false}},
  {t:'Validação de checksum',d:'Migration aplicada alterada: FlywayValidateException, o app não sobe.',foco:['fly'],cfg:{editou:true},code:'Migration checksum mismatch for migration version 3'},
  {t:'Caminho certo',d:'Nova versão. repair só para corrigir histórico após decisão consciente.',code:'+ db/migration/V4__indice_parcelas.sql\nspring.jpa.hibernate.ddl-auto=validate',cfg:{editou:false},foco:['fly']},
  {t:'Boot 4',d:'Use o starter dedicado; com Postgres/Oracle, inclua o módulo do banco.',code:'<artifactId>spring-boot-starter-flyway</artifactId>\n<artifactId>flyway-database-postgresql</artifactId>'}]}],

cenarios:[
 Q('Página de 50 contratos, parcelas lazy, OSIV ligado. Quantos SQL por listagem?',['1','2','51','Depende do cache'],2,'1 + 50: N+1.',{titulo:'N+1',situacao:'Página de 50.',skill:'n1',setup:{n:50},rotulo:'página 50',ate:P=>(P.c.leit||0)>=3,tempo:8,resultado:P=>`${P.s.lastSql} SQL por listagem.`,erros:['Achar que o cache de primeiro nível resolve: são ids diferentes.']}),
 Q('Desligamos open-in-view sem mudar a consulta. O que acontece?',['Fica mais rápido','LazyInitializationException na serialização','Nada'],1,'O contexto fechou antes do acesso.',{titulo:'OSIV desligado',situacao:'open-in-view=false com findAll() lazy.',skill:'osiv',setup:{osiv:false},rotulo:'OSIV off',ate:P=>(P.c.lie||0)>=2,tempo:8,resultado:P=>`${P.c.lie||0} LazyInitializationException.`,erros:['Voltar o OSIV para “resolver”.','Trocar tudo para EAGER.']}),
 Q('default_batch_fetch_size=10 com 50 contratos. SQL por listagem?',['1','6','51'],1,'1 + ceil(50/10).',{titulo:'Batch fetch',situacao:'Lotes de 10.',skill:'n1',setup:{n:50,batch:10},rotulo:'batch 10',ate:P=>(P.c.leit||0)>=3,tempo:8,resultado:P=>`${P.s.lastSql} SQL por listagem.`,erros:['Esquecer que ainda é lazy: sem OSIV, continua LazyInitialization se acessado fora.']}),
 Q('5 débitos/s na mesma margem, sem lock. O que aparece?',['Nada','Lost updates silenciosos','Deadlock'],1,'Ler-calcular-gravar em READ COMMITTED.',{titulo:'Sem lock',situacao:'Débitos concorrentes.',skill:'locks',setup:{rps:0,conc:5},rotulo:'sem lock',ate:P=>(P.c.lost||0)>=3,tempo:10,resultado:P=>`${P.c.lost||0} lost updates.`,erros:['Achar que @Transactional serializa.','Achar que synchronized resolve com várias instâncias.']}),
 Q('Com @Version mas sem retry, o conflito vira…',['Lost update','OptimisticLockException (erro 409 para o cliente)','Espera'],1,'Detecta, mas alguém precisa tratar.',{titulo:'@Version sem retry',situacao:'Otimista sem tratamento.',skill:'locks',setup:{rps:0,conc:5,version:true},rotulo:'@Version',ate:P=>(P.c.e409||0)>=2,tempo:10,resultado:P=>`${P.c.e409||0} débitos recusados, ${P.c.lost||0} lost updates.`,erros:['Retry dentro da mesma transação: precisa de transação nova.']}),
 Q('Alguém editou a V3 já aplicada. O app…',['Sobe e aplica a mudança','Não sobe: checksum diferente','Sobe com aviso'],1,'Flyway valida o histórico.',{titulo:'Migration editada',situacao:'V3 alterada.',skill:'flyway',setup:{editou:true},rotulo:'V3 editada',tempo:4,resultado:P=>'App: '+(fora(P.cfg)?'não subiu.':'no ar.'),erros:['Rodar repair em produção sem entender.','Usar ddl-auto=update em produção.']})],

skills:[
 {id:'osiv',nome:'Contexto, flush e OSIV',curto:'Contexto',
  main:Q('OSIV desligado e findAll() lazy, serializando a entidade. Resultado?',['Funciona','LazyInitializationException'],1,'Contexto fechado.',{setup:{osiv:false},rotulo:'OSIV off',ate:P=>(P.c.lie||0)>=2,tempo:8,resultado:P=>`${P.c.lie||0} exceções.`}),
  nar:Q('Uma entidade gerenciada alterada sem save()…',['Não é gravada','É gravada no flush (dirty checking)'],1,'Managed é rastreada.'),
  devil:Q('OSIV ligado resolve tudo e é padrão, então é boa prática, certo?',['Certo','Não: SQL fora da transação e conexão presa durante a serialização'],1,'O Boot até avisa no log.'),
  explica:'O contexto de persistência vive na transação: rastreia entidades, faz dirty checking e flush. Fechou, as entidades viram detached e lazy não carrega. OSIV estica o contexto até a view, ao custo de SQL fora da transação.',
  reteste:Q('flush() torna os dados permanentes?',['Sim','Não, só o commit'],1,'Flush envia; commit confirma.'),
  tarefa:{texto:'Com <b>OSIV desligado</b>, faça <b>6 listagens</b> sem <b>nenhuma LazyInitializationException</b> e sem SQL fora da transação.',setup:{osiv:false},restricao:c=>!c.osiv,check:P=>(P.c.leit||0)>=6&&!(P.c.lie)&&!(P.c.foraTx),dica:'Busque antes de fechar o contexto. Reinicie o palco depois.',ok:'Busca explícita dentro da transação.'}},
 {id:'n1',nome:'Lazy, eager e N+1',curto:'N+1',
  main:Q('20 contratos lazy acessados em loop. Quantos SQL?',['1','21','40'],1,'1 + N.',{setup:{n:20},rotulo:'N+1',ate:P=>(P.c.leit||0)>=2,tempo:6,resultado:P=>`${P.s.lastSql} SQL.`}),
  nar:Q('Qual é o fetch padrão de @ManyToOne na JPA?',['LAZY','EAGER'],1,'Por isso convém marcar LAZY.'),
  devil:Q('Trocar a coleção para EAGER resolve o N+1, certo?',['Certo','Não: carrega sempre, em todo caso de uso, e muitas vezes ainda em N selects'],1,'Busque por caso de uso.'),
  explica:'N+1 = 1 consulta da lista + 1 por item ao tocar a associação lazy. Corrija por caso de uso: JOIN FETCH/@EntityGraph, <code>default_batch_fetch_size</code>, ou projeção DTO.',
  reteste:Q('50 itens com batch 25. SQL?',['3','26','51'],0,'1 + 2.'),
  tarefa:{texto:'Com <b>40 contratos por página</b>, deixe a listagem com <b>no máximo 3 SQL</b> por 5 listagens seguidas.',setup:{n:40},restricao:c=>c.n>=40,check:P=>(P.c.leit||0)>=5&&P.s.lastSql>0&&P.s.lastSql<=3&&!(P.c.lie),dica:'Duas saídas: buscar junto ou buscar em lotes.',ok:'Consulta ajustada ao caso de uso.'}},
 {id:'locks',nome:'Isolamento e locks',curto:'Locks',
  main:Q('Débitos concorrentes sem lock em READ COMMITTED. O que acontece?',['Correto','Lost update'],1,'O segundo grava por cima.',{setup:{rps:0,conc:5},rotulo:'sem lock',ate:P=>(P.c.lost||0)>=2,tempo:10,resultado:P=>`${P.c.lost||0} lost updates.`}),
  nar:Q('@Version detecta conflito como?',['Trava a linha','UPDATE com where versao = ? afetando 0 linhas'],1,'Otimista.'),
  devil:Q('Lock pessimista em tudo é o mais seguro, sem custo. Certo?',['Certo','Não: espera, deadlock e transações longas seguram conexões'],1,'Escolha pela taxa de conflito.'),
  explica:'READ COMMITTED não evita lost update em ler-calcular-gravar. Use <b>@Version</b> (detecta, trate com retry em transação nova ou 409), <b>FOR UPDATE</b> (impede, com timeout) ou UPDATE atômico condicional.',
  reteste:Q('Retry de OptimisticLockException deve rodar…',['Na mesma transação','Numa transação nova'],1,'A atual já está marcada para rollback.'),
  tarefa:{texto:'Com 5 débitos/s, faça <b>12 débitos</b> sem <b>nenhum lost update</b> e sem <b>nenhum 409</b>.',setup:{rps:0,conc:5},check:P=>(P.c.esc||0)>=12&&!(P.c.lost)&&!(P.c.e409),dica:'Otimista precisa de tratamento; pessimista espera.',ok:'Conflito tratado sem perder dinheiro.'}},
 {id:'flyway',nome:'Flyway e schema',curto:'Flyway',
  main:Q('V3 aplicada foi editada. O app sobe?',['Sim','Não'],1,'Checksum.',{setup:{editou:true},rotulo:'V3 editada',tempo:3,resultado:P=>fora(P.cfg)?'Não subiu.':'Subiu.'}),
  nar:Q('Onde o Flyway guarda o que já aplicou?',['application.yml','flyway_schema_history'],1,'Com checksum.'),
  devil:Q('Em dev, ddl-auto=update é igual ao Flyway e mais rápido. Pode ir para produção, certo?',['Certo','Não: não versiona, não remove, não migra dados e diverge entre ambientes'],1,'Use validate com Flyway.'),
  explica:'Migrations são imutáveis e ordenadas; o histórico tem checksum. Mudança = nova versão. Em produção: <code>ddl-auto=validate</code>. Boot 4: <code>spring-boot-starter-flyway</code> e módulo do banco.',
  reteste:Q('Precisa de um índice novo. O certo é…',['Editar a V3','Criar V4__indice.sql'],1,'Livro-razão.'),
  tarefa:{texto:'<b>Mantendo o Flyway</b>, faça o app subir e atender <b>4 listagens</b>.',setup:{editou:true},restricao:c=>c.flyway,check:P=>(P.c.leit||0)>=4,dica:'A mudança tem que ir para outro arquivo.',ok:'Nova versão, histórico intacto.'}}],

diagnostico:[
 Q('Flush é o mesmo que commit?',['Sim','Não','Só com readOnly','Não sei'],1,'',{skill:'osiv'}),
 Q('20 itens lazy acessados em loop geram quantos SQL?',['1','21','2','Não sei'],1,'',{skill:'n1'}),
 Q('READ COMMITTED evita lost update em ler-calcular-gravar?',['Sim','Não','Só no Oracle','Não sei'],1,'',{skill:'locks'}),
 Q('Pode editar uma migration Flyway já aplicada?',['Sim','Não','Só em dev','Não sei'],1,'',{skill:'flyway'})],

final:{pergunta:Q('Palco: V3 editada, OSIV desligado com findAll lazy, débitos sem lock. O que primeiro?',['Locks','Subir o app (nova V4), depois busca explícita e controle de concorrência','OSIV de volta'],1,'Sem app, nada; depois os dois bugs de dado.',{setup:{editou:true,osiv:false,conc:4},rotulo:'pane',tempo:3}),
 tarefa:{texto:'Mantendo <b>Flyway</b> e <b>OSIV desligado</b>: <b>5 listagens</b> com no máximo 3 SQL e sem LazyInitialization, <b>10 débitos</b> sem lost update nem 409.',setup:{editou:true,osiv:false,conc:4},restricao:c=>c.flyway&&!c.osiv,
  check:P=>(P.c.leit||0)>=5&&P.s.lastSql>0&&P.s.lastSql<=3&&!(P.c.lie)&&(P.c.esc||0)>=10&&!(P.c.lost)&&!(P.c.e409),dica:'Nova V4, JOIN FETCH, e um lock com tratamento. Reinicie o palco.',ok:'Schema versionado, consulta enxuta, concorrência segura.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · Listagem lenta só em produção',partes:[['Cenário.','Tela de contratos com 50 por página e parcelas, em teste 80 ms, em produção 2 s.'],['Diagnóstico.','N+1 (51 SQL) + OSIV segurando conexão durante a serialização. Log de SQL ou métrica de statements por request mostra.'],['Solução.','Projeção DTO ou @EntityGraph para a tela; batch fetch como rede de segurança; OSIV off.','mid']]},
  {q:'Case 2 · Margem negativa',partes:[['Cenário.','Dois canais debitam a mesma margem ao mesmo tempo; auditoria mostra saldo final maior que o devido.'],['Diagnóstico.','Lost update em READ COMMITTED.'],['Solução.','UPDATE condicional atômico (saldo >= valor) ou @Version com retry em transação nova; teste de concorrência com duas threads.','mid']]},
  {q:'Case 3 · Deploy travado',partes:[['Cenário.','Hotfix editou a V7 para corrigir um tipo de coluna; produção não sobe.'],['Solução.','Reverter a edição, criar V8 com ALTER; repair só se a decisão for aceitar o novo checksum, registrada.','mid']]}]}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',itens:[
  {nome:'Write skew',passos:[step('1','Regra: ao menos um plantonista. A e B estão de plantão.'),step('2','T1 vê 2 e remove A; T2 vê 2 e remove B.'),step('3','Linhas diferentes: nenhum lock conflita; zero plantonistas.')],risco:'Só SERIALIZABLE ou lock explícito no conjunto previne.'},
  {nome:'Deadlock',passos:[step('1','T1 trava margem 1, T2 trava margem 2.'),step('2','T1 pede a 2, T2 pede a 1.'),step('3','Banco escolhe uma vítima e aborta.')],fim:'Ordene os locks (por id) e mantenha transações curtas.'}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['EAGER em tudo','Consultas gigantes ou N selects em cascata.'],
  ['Transação em volta de chamada HTTP','Conexão presa pelo tempo da API.'],
  ['JOIN FETCH de coleção + paginação','Paginação em memória (HHH90003004).'],
  ['equals/hashCode com id gerado','Entidade muda de hash depois do persist; quebra Set.'],
  ['Retry de otimista na mesma transação','A transação já está marcada para rollback.'],
  ['ddl-auto=update em produção','Schema não versionado, divergente entre ambientes.'],
  ['Reattach de detached (Hibernate 7)','Não é mais permitido; use merge ou recarregue.']]},
  {tipo:'tabela',titulo:'Otimista × pessimista × UPDATE atômico',head:['Critério','@Version','FOR UPDATE','UPDATE condicional'],rows:[['Quando','Conflito raro','Conflito frequente, regra complexa','Regra cabe numa expressão SQL'],['Custo','Retry/409','Espera, deadlock','Mínimo'],['Bloqueia leitores','Não','Não (só escritores)','Não']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Entidade · Contexto de persistência · Transação'],['Dependentes','Flush e dirty checking · Lazy/eager · OSIV · N+1'],['Avançados','Isolamento e anomalias · Locks · Flyway e evolução de schema · Hibernate 7']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Spring por dentro” (proxy do @Transactional)','Lab “JVM por dentro” (memória de contextos grandes)','Índices e plano de execução','Outbox e consistência com Kafka']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.jboss.org/hibernate/orm/7.0/userguide/html_single/Hibernate_User_Guide.html">Hibernate ORM 7 · User Guide</a>','<a href="https://docs.spring.io/spring-boot/how-to/data-initialization.html">Spring Boot · Database initialization (Flyway)</a>','<a href="https://www.postgresql.org/docs/current/transaction-iso.html">PostgreSQL · Transaction isolation</a>']}]
};
})();
