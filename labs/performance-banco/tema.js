/* Tema: Performance de banco — índices B-tree/compostos, seletividade, EXPLAIN ANALYZE, N+1, batching, connection pool e saturação. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const IDX=['nenhum (seq scan)','(data)','(conta_id)','(conta_id, data)','(data, conta_id)'];
const ICURTO=['nenhum','(data)','(conta)','(conta,data)','(data,conta)'];
const CORES=4,TOCONN=2;

/* ---------- modelo de custo (HIPOTÉTICO, didático) ----------
   Consulta do extrato: WHERE conta_id = ? AND data >= now() - janela ORDER BY data DESC LIMIT 50.
   Custos inventados para ensinar proporções, NÃO são benchmark: seq scan 0,5 ms por 100 mil linhas; busca no heap via índice 5× mais cara por linha;
   varrer entradas de índice 1 ms por milhão; sort 1 ms por 200 mil linhas; ida e volta ao banco 0,3 ms. Banco com 4 núcleos: acima de 8 conexões ativas, tudo fica mais lento. */
function custo(c){const N=c.linhas*1e6,f=c.janela/365,R=c.contaGrande?2e6:50,lim=50,off=c.keyset?0:((c.pagina||1)-1)*lim;let rows,ms,plano;
 if(c.indice===0){rows=N;ms=N/2e5+Math.min(R*f,N)/2e5;plano='seq'}
 else if(c.indice===1){rows=N*f;ms=rows*5/2e5+rows/2e5;plano='data'}
 else if(c.indice===2){rows=R;ms=R*5/2e5+R/2e5;plano='conta'}
 else if(c.indice===3){rows=Math.min(lim+off,R*f);ms=rows*5/2e5+.2;plano='comp'} /* OFFSET: o índice entrega na ordem, mas as off primeiras linhas são lidas e descartadas; keyset começa direto após a última chave vista */
 else{rows=N*f;ms=rows/1e6+R*f*5/2e5+R*f/2e5;plano='inv'}
 const qpr=c.nmais1?1+lim:2;return {rows:Math.round(rows),qms:ms+.3,qpr,svc:ms+.3+(qpr-1)*.3,plano,off}}
const p95=a=>{if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y);return s[Math.ceil(.95*s.length)-1]};
const fmtMs=v=>v>=1000?(v/1000).toFixed(1)+' s':v>=10?Math.round(v)+' ms':v.toFixed(1)+' ms';

function chega(P,arr){const s=P.s;s.n++;const r={arr,id:s.n,amostra:s.n%Math.max(1,Math.ceil(P.cfg.rps/4))===0};s.fila.push(r);if(r.amostra)P.send('cli','app','ok',()=>P.send('app','pool',s.fila.includes(r)&&s.ativos>=P.cfg.pool?'mid':'ok'))}
function inicia(P,r,st){const c=P.cfg,s=P.s;const k=custo(c);const mult=Math.max(1,(s.ativos+1)/(2*CORES));const svc=k.svc*mult/1000;
 s.ativos++;s.exec.push({fim:st+svc,arr:r.arr,amostra:r.amostra});
 if(r.amostra){if(c.nmais1)P.send('app','orm','mid');P.send('pool','db',mult>1?'mid':'ok',()=>P.send('db',k.plano==='seq'||k.plano==='data'?'heap':'idx',k.qms>20?'fail':'ok'))}}
function job(P){const c=P.cfg,s=P.s;const lote=c.batch&&c.idSeq;const rts=lote?1000/50:1000;const ms=rts*1+1000*.05;s.jobMs=ms;s.jobs++;
 s.jobAtivo=P.t+ms/1000;P.send('job','pool',lote?'ok':'fail',()=>P.send('pool','db',lote?'ok':'mid'));P.log('import',{ms,roundtrips:rts})}

const palco={
 nodes:[
  {id:'orm',label:'Hibernate',x:.36,y:.16},{id:'met',label:'Métricas',x:.62,y:.16},{id:'idx',label:'Índice',x:.88,y:.16},
  {id:'cli',label:'Clientes',x:.1,y:.5},{id:'app',label:'App',x:.36,y:.5},{id:'pool',label:'Hikari',x:.62,y:.5},{id:'db',label:'Postgres',x:.88,y:.5},
  {id:'job',label:'Import',x:.1,y:.84},{id:'heap',label:'Tabela',x:.88,y:.84}],
 edges:[{from:'cli',to:'app'},{from:'app',to:'orm',dash:true,show:c=>c.nmais1},{from:'app',to:'pool'},{from:'pool',to:'db'},
  {from:'db',to:'idx'},{from:'db',to:'heap'},{from:'job',to:'pool',dash:true,show:c=>c.importar},{from:'db',to:'met',dash:true}],
 defaults:{linhas:50,contaGrande:false,janela:90,indice:3,pagina:1,keyset:false,nmais1:false,rps:10,pool:10,importar:false,batch:true,idSeq:true},
 controls:[
  {type:'range',key:'linhas',label:'Linhas em lancamento',min:1,max:200,fmt:v=>v+' mi'},
  {type:'toggle',key:'contaGrande',label:'Conta consultada',onTxt:'empresa (2 mi lançamentos)',offTxt:'pessoa (50 lançamentos)'},
  {type:'range',key:'janela',label:'Janela do extrato',min:7,max:365,step:1,fmt:v=>v+' dias'},
  {type:'range',key:'indice',label:'Índice',min:0,max:4,fmt:v=>IDX[v]},
  {type:'range',key:'pagina',label:'Página do extrato (50 por página)',min:1,max:8000,step:1,fmt:v=>'página '+v.toLocaleString('pt-BR')},
  {type:'toggle',key:'keyset',label:'Paginação',onTxt:'keyset (WHERE (data,id) < último visto)',offTxt:'OFFSET (página-1)×50'},
  {type:'toggle',key:'nmais1',label:'Categoria',onTxt:'lazy, 1 query por item (N+1)',offTxt:'JOIN FETCH / batch'},
  {type:'range',key:'rps',label:'Requisições por segundo',min:1,max:40},
  {type:'range',key:'pool',label:'maximumPoolSize',min:1,max:50},
  {type:'toggle',key:'importar',label:'Job de importação (1.000 inserts)'},
  {type:'toggle',key:'batch',label:'hibernate.jdbc.batch_size=50'},
  {type:'toggle',key:'idSeq',label:'ID',onTxt:'SEQUENCE (pooled)',offTxt:'IDENTITY'}],
 presets:[
  {label:'Saudável',cfg:{}},
  {label:'Sem índice',cfg:{indice:0}},
  {label:'Conta grande, índice simples',cfg:{indice:2,contaGrande:true}},
  {label:'Ordem errada no composto',cfg:{indice:4,janela:365}},
  {label:'N+1',cfg:{nmais1:true}},
  {label:'OFFSET profundo',cfg:{contaGrande:true,pagina:6000,rps:30}},
  {label:'Pool pequeno',cfg:{indice:2,contaGrande:true,pool:2,rps:40}},
  {label:'Pool enorme, query lenta',cfg:{indice:0,pool:50,rps:40}},
  {label:'Import sem batch',cfg:{importar:true,batch:false,idSeq:false}}],
 counters:[
  {key:'p95C',label:'p95 (últimas 40)',get:P=>P.s.lat.length?fmtMs(p95(P.s.lat)):'—',dep:['ok']},
  {key:'qprC',label:'Queries por requisição',get:P=>String(custo(P.cfg).qpr),dep:['ok']},
  {key:'poolC',label:'Pool ativo · fila',get:P=>P.s.ativos+'/'+P.cfg.pool+' · '+P.s.fila.length,dep:['ok'],tone:'mid'},
  {key:'to',label:'Timeouts de conexão',tone:'fail'},
  {key:'rowsC',label:'Linhas lidas por consulta',get:P=>custo(P.cfg).rows.toLocaleString('pt-BR'),dep:['ok'],tone:'mid'},
  {key:'jobC',label:'Import de 1.000 linhas',get:P=>P.s.jobs?fmtMs(P.s.jobMs):'—',dep:['job']}],
 windows:[{key:'req',label:'Últimas requisições',size:20}],
 legend:[['ok','resposta abaixo de 100 ms'],['mid','espera por conexão, lenta ou contenção'],['fail','timeout de conexão ou consulta cara'],['mute','—']],
 configNome:'DDL + application.yml (simulação)',
 init(P){return {n:0,fila:[],exec:[],ativos:0,lat:[],reqs:0,jobs:0,jobMs:0,jobAtivo:0}},
 tick(P,dt){const c=P.cfg,s=P.s;const livres=[];
  const concluir=()=>{for(let i=0;i<s.exec.length;){const e=s.exec[i];if(e.fim<=P.t){s.exec.splice(i,1);s.ativos--;livres.push(e.fim);const ms=(e.fim-e.arr)*1000;s.lat.push(ms);if(s.lat.length>40)s.lat.shift();s.reqs++;P.count('ok');P.win('req',ms<100?'ok':'mid');if(e.amostra)P.send('pool','app','ok')}else i++}livres.sort((a,b)=>a-b)};
  concluir();
  for(let i=0;i<s.fila.length;){const r=s.fila[i];if(P.t-r.arr>TOCONN){s.fila.splice(i,1);P.count('to');P.win('req','fail');P.flash('pool','alert');if(r.amostra)P.send('pool','app','fail')}else i++}
  const cap=()=>c.pool-(c.importar&&s.jobAtivo>P.t?1:0);
  const esvazia=()=>{while(s.fila.length&&s.ativos<cap()){const r=s.fila.shift();const st=Math.max(r.arr,livres.length?livres.shift():r.arr);inicia(P,r,Math.min(st,P.t))}};
  esvazia();
  s.accArr=(s.accArr||0)+(dt||0)*c.rps;while(s.accArr>=1){s.accArr-=1;chega(P,P.t-s.accArr/c.rps)}
  esvazia();for(let k=0;k<3&&s.exec.some(e=>e.fim<=P.t);k++){concluir();esvazia()}
  if(c.importar)P.every('job',10,()=>{job(P);P.count('job')})},
 paint(P){const c=P.cfg,s=P.s,k=custo(c);
  P.node('cli',{st:'on',sub:c.rps+' req/s'});P.node('app',{st:'on',sub:k.qpr+' q/req'});
  P.node('orm',{st:c.nmais1?'alert':'off',sub:c.nmais1?'N+1 lazy':'JOIN FETCH'});
  P.node('pool',{st:P.c.to?'alert':s.fila.length?'mid':'on',sub:s.ativos+'/'+c.pool+(s.fila.length?' · fila '+s.fila.length:'')});
  P.node('db',{st:s.ativos>2*CORES?'alert':'on',sub:fmtMs(k.qms)});
  P.node('idx',{st:c.indice===3&&k.off===0?'on':c.indice===0?'off':'mid',sub:ICURTO[c.indice]+(k.off?' +'+(k.off/1000).toFixed(k.off<1e4?1:0)+' mil pulos':'')});
  P.node('heap',{st:k.rows>1e5?'alert':'idle',sub:c.linhas+' mi linhas'});
  P.node('job',{st:!c.importar?'off':c.batch&&c.idSeq?'on':'alert',sub:!c.importar?'desligado':c.batch&&c.idSeq?'lotes de 50':'1 insert/ida'});
  P.node('met',{st:'idle',sub:'p95 '+(s.lat.length?fmtMs(p95(s.lat)):'—')})},
 configText(c){const k=custo(c);return ['-- DDL (simulação)',
  ['-- sem índice além da PK','CREATE INDEX idx_lanc_data ON lancamento (data);','CREATE INDEX idx_lanc_conta ON lancamento (conta_id);','CREATE INDEX idx_lanc_conta_data ON lancamento (conta_id, data DESC, id DESC);  -- id desempata a ordem (keyset)','CREATE INDEX idx_lanc_data_conta ON lancamento (data, conta_id);'][c.indice],
  '','SELECT * FROM lancamento','  WHERE conta_id = :conta AND data >= now() - interval \''+c.janela+' days\'',
  ...(c.keyset?['    AND (data, id) < (:ultimaData, :ultimoId)   -- keyset: continua após o último item visto','  ORDER BY data DESC, id DESC LIMIT 50;']:['  ORDER BY data DESC, id DESC','  LIMIT 50 OFFSET '+((c.pagina-1)*50)+';   -- página '+c.pagina]),'',
  'spring:','  datasource.hikari:','    maximum-pool-size: '+c.pool,'    connection-timeout: '+TOCONN*1000+'   # didático; padrão do Hikari é 30000',
  '  jpa.properties.hibernate:','    jdbc.batch_size: '+(c.batch?50:'(não definido)'),'    order_inserts: '+c.batch,
  '    default_batch_fetch_size: '+(c.nmais1?'(não definido)':16),
  '# @Id @GeneratedValue(strategy = '+(c.idSeq?'SEQUENCE':'IDENTITY')+')'+(c.idSeq?'':'   # IDENTITY desliga o batch de INSERT'),
  '# custo estimado (hipotético): '+fmtMs(k.qms)+' por consulta, '+k.qpr+' queries por requisição'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,k=custo(c),t=[];
  t.push(`Índice <b>${IDX[c.indice]}</b>: cada consulta lê ~<b>${k.rows.toLocaleString('pt-BR')}</b> linha(s) e custa ~${fmtMs(k.qms)} (modelo hipotético).`);
  if(s.lat.length)t.push(`p95 das últimas ${s.lat.length}: <b>${fmtMs(p95(s.lat))}</b>.`);
  if(c.nmais1)t.push(`N+1: ${k.qpr} queries por requisição.`);
  if(k.off&&c.indice===3)t.push(`OFFSET ${k.off.toLocaleString('pt-BR')}: o banco lê e descarta essas linhas antes de devolver 50.`);
  else if(c.keyset)t.push('Keyset: a consulta começa na última chave vista; custo não depende da página.');
  const util=c.rps*k.svc/1000;t.push(`Lei de Little: ${c.rps} req/s × ${fmtMs(k.svc)} ≈ <b>${util.toFixed(1)}</b> conexão(ões) ocupadas em média, pool de ${c.pool}.`);
  if(P.c.to)t.push(`<b>${P.c.to}</b> requisição(ões) desistiram esperando conexão.`);
  if(s.ativos>2*CORES)t.push(`${s.ativos} conexões ativas para ${CORES} núcleos: contenção no banco.`);
  if(c.importar&&s.jobs)t.push(`Import: ${fmtMs(s.jobMs)} por 1.000 linhas.`);
  return t.join(' ')}
};

/* ---------- EXPLAIN simulado ---------- */
function explain(c){const k=custo(c),N=c.linhas*1e6,R=c.contaGrande?2e6:50,f=c.janela/365,n=x=>Math.round(x).toLocaleString('en-US');
 const cond=`(data >= (now() - '${c.janela} days'::interval))`;const L=[];
 L.push(`Limit  (actual time=… rows=${n(Math.min(50,R*f))} loops=1)`);
 if(k.plano==='comp'){L.push(`  ->  Index Scan using idx_lanc_conta_data on lancamento  (rows=${n(k.rows)})`,'        Index Cond: ((conta_id = 42) AND '+cond+(c.keyset?' AND (ROW(data, id) < ROW(:d, :id))':'')+')',`        Buffers: shared hit=${n(k.rows+4)}`);if(k.off)L.splice(1,0,`  -- OFFSET ${n(k.off)}: ${n(k.off)} linhas lidas e descartadas pelo nó Limit`)}
 else{L.push(`  ->  Sort  (Sort Method: top-N heapsort)`,'        Sort Key: data DESC');
  if(k.plano==='seq')L.push('        ->  Parallel Seq Scan on lancamento','              Filter: ((conta_id = 42) AND '+cond+')',`              Rows Removed by Filter: ${n(N-R*f)}`);
  if(k.plano==='data')L.push('        ->  Bitmap Heap Scan on lancamento','              Recheck Cond: '+cond,'              Filter: (conta_id = 42)',`              Rows Removed by Filter: ${n(N*f-R*f)}`,'              ->  Bitmap Index Scan on idx_lanc_data');
  if(k.plano==='conta')L.push('        ->  Index Scan using idx_lanc_conta on lancamento','              Index Cond: (conta_id = 42)','              Filter: '+cond,`              Rows Removed by Filter: ${n(R-R*f)}`);
  if(k.plano==='inv')L.push('        ->  Index Scan using idx_lanc_data_conta on lancamento','              Index Cond: ('+cond+' AND (conta_id = 42))',`              -- varre ~${n(N*f)} entradas do índice para achar ${n(R*f)}`)}
 L.push('Planning Time: 0.2 ms',`Execution Time: ${fmtMs(k.qms-.3)}   -- números simulados pelo modelo do lab`);return L.join('\n')}

const CONC=[
 ['B-tree','Estrutura de índice padrão no PostgreSQL e no Oracle: árvore balanceada e ordenada.','Serve para igualdade, intervalos e ORDER BY na ordem do índice. Altura pequena (3–4 níveis em tabelas grandes) e folhas encadeadas.','Índice remissivo de um livro, em ordem alfabética.'],
 ['Índice composto','Índice sobre várias colunas, ordenado pela primeira, depois pela segunda.','Regra prática: colunas de igualdade primeiro, depois a de intervalo/ordenação. (conta_id, data) atende “conta = ? e data ≥ ? order by data” lendo só as 50 linhas. (data, conta_id) obriga a varrer o intervalo de datas inteiro.','Lista telefônica: sobrenome, depois nome. Achar todos os “Silva, Ana” é fácil; achar todas as “Ana” não.'],
 ['Seletividade','Fração das linhas que o filtro devolve.','Filtro pouco seletivo (90 dias de uma tabela de 1 ano = 25%) faz o planner preferir seq scan, e está certo. Índice ajuda quando devolve poucas linhas, ou quando evita sort com LIMIT.','Procurar “pessoas de olhos castanhos” num censo: melhor ler tudo.'],
 ['EXPLAIN (ANALYZE, BUFFERS)','Mostra o plano escolhido e, com ANALYZE, executa e mede tempo e linhas reais.','Compare rows estimadas × reais (estatística ruim), procure Seq Scan com muito “Rows Removed by Filter”, Sort grande e Buffers read altos. No PostgreSQL 18, BUFFERS passou a vir por padrão com ANALYZE. ANALYZE executa de verdade: cuidado com UPDATE/DELETE.','Raio-X da consulta.'],
 ['N+1','1 query para a lista + 1 por item para uma associação lazy.','Com 50 itens são 51 idas ao banco: cada uma barata, a soma cara, e o pool fica ocupado. Correção: JOIN FETCH, @EntityGraph, default_batch_fetch_size ou projeção DTO.','Ir ao mercado 50 vezes, uma por item da lista.'],
 ['Batching de escrita','Agrupar vários INSERT/UPDATE numa ida ao banco.','Hibernate: hibernate.jdbc.batch_size e order_inserts. Com GenerationType.IDENTITY o Hibernate desabilita o batch de INSERT (precisa do id na hora); use SEQUENCE com pooled optimizer.','Levar as compras num carrinho, não uma por vez.'],
 ['Connection pool','Conjunto fixo de conexões reutilizadas (HikariCP no Spring Boot, padrão 10).','Lei de Little: conexões ocupadas ≈ vazão × tempo de uso. Pool pequeno demais → fila e timeout; grande demais → banco com mais trabalho simultâneo do que núcleos, todos ficam lentos. O wiki do HikariCP sugere começar perto de (núcleos × 2) + discos efetivos e medir.','Caixas de supermercado: poucos fazem fila, caixas demais para um só estoquista não aceleram nada.'],
 ['Saturação','Recurso com utilização perto de 100%: a fila cresce de forma não linear.','Sinais: espera por conexão (Hikari pending), CPU do banco alta, wait events, p99 explodindo antes da média. Média engana; olhe percentis.','Rodovia a 95% da capacidade: um carro freia e forma engarrafamento.']];

window.TEMA={
id:'performance-banco',titulo:'Performance de banco de dados',curto:'Performance de banco',alvo:4,
premissa:'Nível assumido: intermediário (SQL, JPA/Hibernate, Spring Boot). Referência: PostgreSQL e HikariCP. O modelo de custo do palco é HIPOTÉTICO e serve para mostrar proporções e causas; não é benchmark. Meça no seu ambiente.',
palco,
inicio:{titulo:'Diagnosticar antes de otimizar',
 lead:'A tela de extrato ficou lenta. Pode ser o índice, a ordem das colunas, o N+1 do Hibernate, o pool pequeno ou o pool grande demais. Este lab treina o caminho: medir percentis, ler o plano, achar o gargalo dominante e corrigir com a menor mudança que o explica.',
 pontos:[['A propriedade','p95 dentro do objetivo sem timeouts, com evidência (plano e métrica) de que a correção atacou a causa.'],
  ['Ferramentas','EXPLAIN (ANALYZE, BUFFERS), pg_stat_statements, métricas do Hikari, percentis por endpoint.'],
  ['Decisões','Qual índice e em que ordem · OFFSET × keyset · JOIN FETCH × batch fetch × DTO · tamanho do pool · batch de escrita e geração de id.'],
  ['Limites','Profiling de JVM e capacity planning geral ficam no lab 30; locks no lab 16; cache no lab 20.']]},
labIntro:'Mude um controle por vez e veja p95, linhas lidas e o pool. Abaixo do palco há um EXPLAIN simulado do estado atual.',
labExtra(box,api){const P=api&&api.P;const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;font:12px/1.5 JetBrains Mono,monospace;background:var(--s2);border:1px solid var(--line);border-radius:10px;padding:10px;overflow-x:auto';
 const h=document.createElement('h3');h.textContent='EXPLAIN (ANALYZE, BUFFERS) simulado';const p=document.createElement('p');p.className='muted';p.textContent='Plano gerado a partir da configuração atual. Formato inspirado no PostgreSQL; números saem do modelo hipotético do lab.';
 const cfg=()=>(P&&P.cfg&&P.cfg.indice!==undefined)?P.cfg:window.TEMA.palco.defaults;
 const b=document.createElement('button');b.className='seg';b.textContent='Gerar para o estado atual';b.addEventListener('click',()=>{pre.textContent=explain(cfg())});
 box.append(h,p,b,pre);pre.textContent=explain(cfg())},

context:[
 {titulo:'Sem índice',cfg:{indice:0},texto:'Extrato de uma pessoa numa tabela de 50 milhões de lançamentos. Sem índice, o banco lê a tabela inteira para devolver 50 linhas.',olhe:'linhas lidas por consulta e o p95.',foco:['db','heap']},
 {titulo:'Índice na coluna errada',cfg:{indice:1},texto:'Índice em (data): 90 dias são 25% da tabela. Pouco seletivo; o plano ainda lê milhões de linhas.',olhe:'“Linhas lidas” caindo pouco.',foco:['idx']},
 {titulo:'Índice simples resolve… até a conta grande',cfg:{indice:2,contaGrande:true},texto:'(conta_id) é ótimo para pessoas (50 lançamentos), mas a conta de uma empresa tem 2 milhões: o banco lê todos e ordena.',olhe:'p95 subindo quando a conta é grande.',foco:['idx','db']},
 {titulo:'Composto na ordem certa',cfg:{indice:3,contaGrande:true},texto:'(conta_id, data DESC): igualdade primeiro, ordenação depois. O LIMIT 50 lê exatamente 50 entradas, sem sort.',olhe:'50 linhas lidas e p95 de poucos milissegundos.',foco:['idx']},
 {titulo:'N+1 do Hibernate',cfg:{nmais1:true},texto:'A tela mostra a categoria de cada lançamento. Associação lazy: 1 + 50 queries por requisição.',olhe:'o nó Hibernate e “Queries por requisição = 51”.',foco:['orm','app']},
 {titulo:'Pool: pequeno e grande demais',cfg:{indice:2,contaGrande:true,pool:2,rps:40},texto:'Pool de 2 com consultas de 60 ms a 40 req/s: precisa de ~2,4 conexões. Fila e timeouts. Aumentar o pool ajuda até o banco saturar; corrigir a consulta resolve.',olhe:'fila no Hikari e timeouts. Depois teste o preset “Pool enorme, query lenta”.',foco:['pool']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O método','<ol><li>Defina o objetivo (ex.: p95 &lt; 200 ms no extrato).</li><li>Meça por endpoint e por query (pg_stat_statements: total_exec_time, calls, mean).</li><li>Ache a query dominante (maior tempo total, não maior tempo unitário).</li><li>EXPLAIN (ANALYZE, BUFFERS) com parâmetros reais.</li><li>Mude uma coisa, meça de novo.</li></ol>'],
  ['Lei de Little no pool','<p>L = λ × W. Conexões ocupadas = requisições/s × tempo que cada uma segura a conexão. 40 req/s × 60 ms = 2,4 conexões. Se a query cai para 1 ms, 40 × 1 ms = 0,04: o pool de 2 sobra.</p>'],
  ['Por que o pool grande piora','<p>O banco tem núcleos e discos finitos. Mais conexões ativas que isso viram troca de contexto e disputa por locks e buffers: cada consulta fica mais lenta, que ocupa mais conexões, que deixa tudo mais lento. Pool é limitador de concorrência, não acelerador.</p>'],
  ['Estatísticas','<p>O planner decide com estatísticas (ANALYZE/autovacuum). Distribuição muito desigual (contas de pessoa × empresa) pode pedir planos diferentes por parâmetro; plano genérico de prepared statement pode ser ruim para a conta grande.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Índice composto (igualdade, depois intervalo/ordem)','Consulta frequente com filtro + ORDER BY + LIMIT.','Coluna de baixa seletividade sozinha; tabela com escrita muito intensa e leitura rara.','Leitura rápida; cada índice custa escrita, espaço e vacuum.'],
   ['Não criar índice (seq scan)','Tabela pequena ou consulta que lê grande parte das linhas (relatório).','Consulta OLTP por chave em tabela grande.','Zero custo de escrita; leitura proporcional ao tamanho.'],
   ['JOIN FETCH / @EntityGraph','Lista pequena que sempre precisa da associação.','Duas coleções ao mesmo tempo (produto cartesiano) ou paginação com coleção.','1 query; risco de linhas duplicadas e paginação em memória.'],
   ['default_batch_fetch_size / projeção DTO','Associações opcionais, listas paginadas, telas só de leitura.','Quando precisa de entidade gerenciada para alterar.','Poucas queries; DTO perde o dirty checking.'],
   ['Aumentar o pool','Utilização do pool alta com banco ocioso.','Banco já saturado ou query lenta (aumenta a contenção).','Mais concorrência; pode piorar todos.'],
   ['Paginação OFFSET','Poucas páginas, usuário pula para “página 7”, total exibido, dados quase estáticos.','Rolagem infinita ou export de extrato longo; tabela com escrita concorrente (itens pulados/duplicados entre páginas).','Simples e permite saltar; custo cresce com a página (lê e descarta OFFSET linhas).'],
   ['Paginação keyset (seek)','Feed/extrato rolado em sequência, API com cursor, export em lotes.','Precisa saltar para página arbitrária ou ordenar por coluna sem índice.','Custo constante por página e estável sob inserções; exige ordem única (data, id), índice que cubra a ordem e cursor opaco.'],
   ['Batch de escrita + SEQUENCE','Importações e jobs com muitos INSERTs.','Precisa do id gerado pelo banco a cada linha imediatamente (IDENTITY).','Menos idas; exige sequence com allocationSize coerente.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Índice demais','<p>Cada INSERT atualiza todos os índices. Índices sem uso (pg_stat_user_indexes.idx_scan = 0) custam escrita, espaço e tempo de vacuum. Revise periodicamente.</p>'],
   ['Criar índice em produção','<p><code>CREATE INDEX</code> comum bloqueia escrita na tabela. Use <code>CREATE INDEX CONCURRENTLY</code> (mais lento, não roda dentro de transação, pode deixar índice INVALID se falhar). Migração com Flyway precisa marcar isso (lab 19).</p>'],
   ['Média esconde a cauda','<p>Média de 20 ms com p99 de 3 s é comum quando há conta grande. Alerte por percentil e por endpoint.</p>'],
   ['OFFSET profundo','<p><code>LIMIT 50 OFFSET 300000</code> obriga o banco a produzir e descartar 300 mil linhas, mesmo com o índice certo. Robôs e exportações que percorrem todas as páginas transformam isso em custo quadrático. Detecção: pg_stat_statements com mean_exec_time crescendo com o parâmetro; mitigação: keyset ou limite máximo de página no contrato.</p>'],
   ['Timeout de conexão como sintoma','<p>Hikari “Connection is not available, request timed out” quase nunca é falta de pool: é query lenta, transação longa (I/O dentro de @Transactional) ou vazamento de conexão. Ative leakDetectionThreshold em homologação.</p>']]},
  {tipo:'classificar',titulo:'Escolha a correção',intro:'Qual mudança ataca a causa?',itens:[
   ['Seq Scan com “Rows Removed by Filter: 49.999.950”','Índice começando pela coluna de igualdade','A consulta quer poucas linhas e lê a tabela inteira.'],
   ['51 queries iguais por requisição no log do Hibernate','JOIN FETCH, batch fetch ou DTO','É N+1, não índice.'],
   ['Hikari pending alto, CPU do banco a 20%, query de 2 ms','Aumentar o pool (com medida)','O banco está ocioso; a fila é do pool.'],
   ['Hikari pending alto, CPU do banco a 95%','Corrigir as queries caras; não aumentar o pool','Mais conexões só aumentam a contenção.'],
   ['Export do extrato de 2 anos fica mais lento a cada página','Keyset com cursor (data, id)','OFFSET relê tudo o que já foi entregue; keyset continua de onde parou.'],
   ['Tela com “ir para a página 3 de 12”, conta de pessoa','OFFSET é aceitável','Poucas linhas, salto arbitrário pedido pelo produto; keyset seria complexidade sem ganho.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'tabela',titulo:'Problema e requisitos',head:['Item','Conteúdo'],rows:[
   ['Problem Statement','Extrato do banco fictício lento em horário de pico, com timeouts de conexão.'],
   ['Funcionais','Extrato paginado dos últimos N dias, com categoria de cada lançamento.'],
   ['Não funcionais','p95 &lt; 200 ms e p99 &lt; 500 ms (hipótese); zero timeouts de conexão em pico de 400 req/s.'],
   ['Constraints','Tabela com 50 milhões de linhas crescendo 10 milhões/mês (hipótese); PostgreSQL com 4 núcleos; 6 pods da aplicação.']]},
  {tipo:'html',titulo:'Capacity Estimation (premissas explícitas)',html:'<p>Premissas hipotéticas: pico de 400 req/s divididos em 6 pods ≈ 67 req/s por pod.</p><ul><li>Query com índice composto ≈ 2 ms de conexão: 67 × 0,002 = <b>0,13 conexão</b> por pod.</li><li>Query com seq scan ≈ 250 ms: 67 × 0,25 = <b>16,7 conexões</b> por pod → 100 no total para um banco de 4 núcleos: saturação.</li><li>Pool total = 6 pods × 10 = 60 conexões; limite recomendado para começar (wiki HikariCP): ~(4 × 2) + 1 ≈ <b>9 ativas</b> no banco.</li></ul><p class="muted">Conclusão: nenhum tamanho de pool salva o seq scan; com o índice certo, o pool padrão sobra.</p>'},
  {tipo:'acordeao',titulo:'Arquitetura e análise',itens:[
   ['Architecture / Communication','<p>Leitura síncrona (o cliente espera o extrato). Réplica de leitura é opção depois de corrigir a query, aceitando atraso de replicação (lab 19).</p>'],
   ['Data Strategy','<p>Índice (conta_id, data DESC); particionamento por mês quando o volume exigir; paginação por keyset (WHERE data &lt; :ultimo) em vez de OFFSET.</p>'],
   ['Failure Analysis','<p>Plano muda após crescimento ou estatística velha → regressão silenciosa: monitore pg_stat_statements por query. Criação de índice bloqueante em produção → CONCURRENTLY.</p>'],
   ['Scalability','<p>Primeiro reduzir trabalho por requisição; depois réplicas de leitura; depois cache (lab 20) ou CQRS (lab 26).</p>'],
   ['Security','<p>Consultas lentas são vetor de negação de serviço: limite janela e tamanho de página no contrato da API.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Índice composto','Aumentar pool','Réplica de leitura','Cache'],rows:[
   ['Ataca a causa (trabalho por query)','Sim','Não','Não','Evita a query'],
   ['Custo de escrita','+1 índice','Nenhum','Replicação','Invalidação'],
   ['Consistência','Total','Total','Atraso de réplica','Dado velho'],
   ['Risco','Lock na criação (use CONCURRENTLY)','Contenção no banco','Leitura velha','Stampede']]},
  {tipo:'html',titulo:'Decision Record (ADR curto)',html:'<p><b>Decisão:</b> índice (conta_id, data DESC) criado CONCURRENTLY; categoria por JOIN FETCH na consulta do extrato; paginação keyset; pool mantido em 10 por pod; alerta por p95/p99 e por query em pg_stat_statements.</p><p><b>Rejeitado:</b> aumentar o pool para 50 (piora a contenção) e cache do extrato (resolve sintoma, adiciona invalidação).</p>'}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['EXPLAIN × EXPLAIN ANALYZE','EXPLAIN estima; ANALYZE executa e mede (cuidado com DML).'],
  ['Índice existe × índice é usado','O planner pode preferir seq scan; confira o plano e pg_stat_user_indexes.'],
  ['Mais conexões × mais vazão','Só até o banco saturar; depois, menos vazão.'],
  ['LAZY × N+1','LAZY é o padrão certo para coleções; N+1 é o acesso em laço sem fetch planejado.'],
  ['Latência média × p95','A média esconde a cauda; SLO se escreve em percentil.']]},
 {tipo:'tabela',titulo:'Como testar e observar',head:['Evidência','Como obter'],rows:[
  ['Plano','EXPLAIN (ANALYZE, BUFFERS) com parâmetros reais, para conta pequena e grande.'],
  ['Queries por requisição','Hibernate statistics ou datasource-proxy em teste: asserção “no máximo 2 queries”.'],
  ['Pool','Métricas hikaricp_connections_active, _pending, _timeout_total (Micrometer).'],
  ['Regressão','Teste de carga curto (Gatling/k6) no pipeline com limite de p95.']]},
 {tipo:'tabela',titulo:'Métricas do banco: o que cada uma revela',head:['Métrica / view','Pergunta que responde','Sinal de problema'],rows:[
  ['pg_stat_statements (calls, total_exec_time, mean_exec_time, rows, shared_blks_read)','Qual query domina o tempo total?','Uma query com total_exec_time muito acima das outras; rows/calls alto para consulta OLTP.'],
  ['pg_stat_user_tables (seq_scan, seq_tup_read, idx_scan)','Tabelas grandes lidas sequencialmente?','seq_tup_read crescendo rápido numa tabela de milhões de linhas.'],
  ['pg_stat_user_indexes (idx_scan)','Índice está sendo usado?','idx_scan = 0 por semanas: custo de escrita sem benefício.'],
  ['pg_stat_activity (state, wait_event_type, xact_start)','O que as conexões estão esperando agora?','Muitas em “idle in transaction” (transação aberta sem trabalho) ou esperando Lock/IO.'],
  ['Cache hit (blks_hit / (blks_hit + blks_read))','O conjunto de trabalho cabe na memória?','Queda súbita após crescimento da tabela ou novo relatório.'],
  ['hikaricp_connections_active / pending / usage / timeout_total','O gargalo é o pool ou o banco?','pending &gt; 0 com banco ocioso → pool/transação longa; pending com banco saturado → query.']],nota:'Nomes conforme PostgreSQL 17–19 e Micrometer/HikariCP (consulta em 07/12/2026). Oracle tem equivalentes (AWR, V$SQL, V$SESSION).'}],

passosCfg:{rps:4},
passos:[
 {titulo:'Ler um plano',intro:'Do sintoma à causa.',passos:[
  {t:'Sintoma',d:'p95 do extrato em 400 ms, só para algumas contas.',foco:['met','app']},
  {t:'Query dominante',d:'pg_stat_statements ordenado por total_exec_time aponta o SELECT do extrato.',foco:['db'],code:"SELECT query, calls, round(mean_exec_time) ms, round(total_exec_time) total\nFROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 5;"},
  {t:'EXPLAIN com a conta grande',d:'Index Scan em (conta_id) + Sort de 2 milhões de linhas. Para a conta pequena, o mesmo plano é ótimo.',foco:['idx','db'],caminho:['pool','db','idx']},
  {t:'Hipótese',d:'Falta a data no índice: o banco lê toda a conta para ordenar e pegar 50.',foco:['idx']},
  {t:'Correção',d:'Índice composto criado sem bloquear escrita.',foco:['idx'],code:'CREATE INDEX CONCURRENTLY idx_lanc_conta_data\n  ON lancamento (conta_id, data DESC);'},
  {t:'Medir de novo',d:'Index Scan lendo 50 entradas, sem Sort. p95 cai; registrar antes/depois.',foco:['met']}]},
 {titulo:'N+1 e batch',passos:[
  {t:'O laço inocente',d:'O template chama <code>l.getCategoria().getNome()</code> para cada item: 50 SELECTs por PK.',foco:['orm','app'],caminho:['app','orm'],tipo:'mid',code:'List<Lancamento> ls = repo.extrato(conta, desde);\nls.forEach(l -> dto.add(l.getCategoria().getNome())); // 1 query por item'},
  {t:'JOIN FETCH',d:'Uma query traz lançamento e categoria.',foco:['app'],code:'@Query("select l from Lancamento l join fetch l.categoria\n        where l.conta.id = :c and l.data >= :d order by l.data desc")'},
  {t:'Alternativa: batch fetch',d:'<code>hibernate.default_batch_fetch_size=16</code>: categorias carregadas em lotes com IN.',foco:['orm']},
  {t:'INSERT em lote',d:'batch_size=50 + order_inserts; o id precisa vir de SEQUENCE (pooled), porque IDENTITY desliga o batch.',foco:['job','pool'],caminho:['job','pool','db'],code:'@Id @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "lanc_seq")\n@SequenceGenerator(name = "lanc_seq", allocationSize = 50)\nLong id;'}]},
 {titulo:'Pool e saturação',passos:[
  {t:'Little',d:'40 req/s × 60 ms = 2,4 conexões ocupadas em média.',foco:['pool']},
  {t:'Pool de 2',d:'Fila cresce; quem espera mais que connectionTimeout recebe erro.',foco:['pool'],caminho:['app','pool'],tipo:'fail'},
  {t:'Pool de 50 com query lenta',d:'Mais conexões ativas que 2 × núcleos: cada query fica mais lenta e a fila não some.',foco:['db'],tipo:'mid'},
  {t:'A correção certa',d:'Query de 1 ms: 40 × 0,001 = 0,04 conexão. O pool padrão sobra.',foco:['idx','pool']}]},
 {titulo:'Paginação: OFFSET × keyset',intro:'Mesmo índice, custo diferente por página.',passos:[
  {t:'OFFSET',d:'Página 6.000 da conta da empresa: o índice entrega na ordem, mas o nó Limit descarta 299.950 linhas antes de devolver 50.',foco:['idx','db'],caminho:['pool','db','idx'],tipo:'mid',cfg:{contaGrande:true,pagina:6000},code:'SELECT * FROM lancamento\n WHERE conta_id = :c\n ORDER BY data DESC, id DESC\n LIMIT 50 OFFSET 299950;'},
  {t:'Instabilidade',d:'Se entra um lançamento novo entre a página 1 e a 2, tudo desloca uma posição: um item aparece duas vezes. Com exclusões, um item some.',foco:['app'],estado:['página 2 começa no item 51','novo item no topo: página 2 repete o item 50']},
  {t:'Keyset',d:'O cliente devolve a última chave vista; o banco desce no índice direto até ela. Custo igual na página 1 e na 6.000.',foco:['idx'],caminho:['pool','db','idx'],cfg:{contaGrande:true,pagina:6000,keyset:true},code:'SELECT * FROM lancamento\n WHERE conta_id = :c\n   AND (data, id) < (:ultimaData, :ultimoId)\n ORDER BY data DESC, id DESC\n LIMIT 50;'},
  {t:'Desempate e índice',d:'A ordem precisa ser única: data sozinha repete. Use (data, id) na ordem e no índice (conta_id, data DESC, id DESC). Comparação de linha (row value) funciona no PostgreSQL; em outros bancos, expanda para data &lt; :d OR (data = :d AND id &lt; :id).',foco:['idx']},
  {t:'Contrato da API',d:'Exponha um cursor opaco (base64 de data+id), não “page=6000”. Custo: não dá para saltar para página arbitrária nem mostrar “página X de Y” barato.',foco:['app','cli'],code:'GET /contas/42/extrato?limit=50&cursor=eyJkIjoiMjAyNi0xMS0zMCIsImlkIjo5ODc2fQ'}]}],

cenarios:[
 Q('Sem índice, 50 milhões de linhas, extrato de uma pessoa. Quantas linhas o banco lê para devolver 50?',['50','Cerca de 50 mil','A tabela inteira','Nenhuma: usa a PK'],2,'Seq scan com filtro: lê tudo e descarta quase tudo.',
  {titulo:'Seq scan',situacao:'Índice: nenhum.',skill:'indice',setup:{indice:0},rotulo:'sem índice',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`${custo(P.cfg).rows.toLocaleString('pt-BR')} linhas lidas por consulta; p95 ${fmtMs(p95(P.s.lat))}.`,
   erros:['Achar que a PK ajuda num filtro por conta_id.']}),
 Q('Índice (conta_id) e a conta de uma empresa com 2 milhões de lançamentos. O que domina o custo?',['A PK','Ler e ordenar todos os lançamentos da conta para pegar 50','O pool','A rede'],1,'O índice acha a conta, mas não a ordem por data.',
  {titulo:'Conta grande',situacao:'Índice (conta_id), conta empresa.',skill:'indice',antes:{indice:2},setup:{indice:2,contaGrande:true},rotulo:'conta grande',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`p95 ${fmtMs(p95(P.s.lat))}; ${custo(P.cfg).rows.toLocaleString('pt-BR')} linhas lidas.`,
   erros:['Testar só com contas pequenas.']}),
 Q('Índice composto em ordem invertida (data, conta_id), janela de 365 dias. Resultado?',['Igual ao (conta_id, data)','Varre o ano inteiro de entradas do índice','Seq scan','Erro'],1,'A primeira coluna é intervalo: o banco percorre o intervalo e filtra a conta.',
  {titulo:'Ordem do composto',situacao:'Índice (data, conta_id), janela 365 dias.',skill:'seletividade',setup:{indice:4,janela:365},rotulo:'ordem invertida',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`p95 ${fmtMs(p95(P.s.lat))}; ~${custo(P.cfg).rows.toLocaleString('pt-BR')} entradas varridas.`,
   erros:['Achar que a ordem das colunas no composto não importa.']}),
 Q('N+1 ligado com o índice certo. Quantas queries por requisição?',['1','2','51','50'],2,'1 da lista + 1 por item.',
  {titulo:'N+1',situacao:'Associação lazy acessada em laço.',skill:'nmais1',setup:{nmais1:true},rotulo:'N+1',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`${custo(P.cfg).qpr} queries por requisição; p95 ${fmtMs(p95(P.s.lat))}.`,
   erros:['Trocar para EAGER: espalha o problema para todas as consultas.']}),
 Q('Pool de 2, 40 req/s, query de ~60 ms. O que acontece?',['Nada','Fila e timeouts de conexão','O banco cai','Deadlock'],1,'Precisa de ~2,4 conexões em média; com 2, a fila só cresce.',
  {titulo:'Pool pequeno',situacao:'Pool 2, 40 req/s, conta grande com índice simples.',skill:'pool',setup:{indice:2,contaGrande:true,pool:2,rps:40},rotulo:'pool pequeno',ate:P=>(P.c.to||0)>=5,tempo:12,resultado:P=>`${P.c.to||0} timeout(s) de conexão; fila ${P.s.fila.length}.`,
   erros:['Subir o pool sem olhar a query.']}),
 Q('Pool de 50, seq scan, 40 req/s. Mais conexões resolvem?',['Sim','Não: conexões ativas passam de 2 × núcleos e todas as consultas ficam mais lentas','Sim, se for Hikari'],1,'Pool grande transforma fila no pool em contenção no banco.',
  {titulo:'Pool enorme',situacao:'Pool 50, sem índice, 40 req/s.',skill:'pool',setup:{indice:0,pool:50,rps:40},rotulo:'pool enorme',ate:P=>P.s.reqs>=30,tempo:14,resultado:P=>`p95 ${fmtMs(p95(P.s.lat))}; ${P.s.ativos} conexões ativas para ${CORES} núcleos.`,
   erros:['Medir só o pool e não o banco.']}),
 Q('Import com batch_size=50 mas ID IDENTITY. Quantas idas ao banco para 1.000 linhas?',['20','1.000','1','50'],1,'IDENTITY desliga o batch de INSERT no Hibernate.',
  {titulo:'Batch que não batcha',situacao:'Import ligado, batch ligado, ID IDENTITY.',skill:'batch',setup:{importar:true,batch:true,idSeq:false},rotulo:'IDENTITY',ate:P=>P.s.jobs>=1,tempo:14,resultado:P=>`Import levou ${fmtMs(P.s.jobMs)} (modelo).`,
   erros:['Ligar batch_size e não conferir o log do driver.']}),
 Q('Índice composto certo, conta da empresa, página 6.000 com OFFSET. A consulta custa o mesmo que a página 1?',['Sim, o índice resolve','Não: lê e descarta ~300 mil linhas antes das 50','Dá erro de OFFSET grande','Vira seq scan'],1,'OFFSET não “pula” no índice: o executor percorre as linhas e descarta. Keyset começa na chave certa.',
  {titulo:'OFFSET profundo',situacao:'Índice (conta_id, data), conta empresa, página 6.000, 30 req/s.',skill:'paginacao',antes:{contaGrande:true,pagina:1,rps:30},setup:{contaGrande:true,pagina:6000,rps:30},rotulo:'página 6.000',ate:P=>P.s.reqs>=30,tempo:12,resultado:P=>`${custo(P.cfg).rows.toLocaleString('pt-BR')} linhas lidas por página; p95 ${fmtMs(p95(P.s.lat))} (na página 1 eram 50 linhas).`,
   erros:['Achar que o índice certo torna qualquer página barata.','Resolver com cache da contagem total sem atacar o OFFSET.']})],

skills:[
 {id:'indice',nome:'Índice composto e plano',curto:'Índice',
  main:Q('Para WHERE conta_id = ? AND data >= ? ORDER BY data DESC LIMIT 50, qual índice lê só ~50 entradas?',['(data)','(conta_id)','(conta_id, data DESC)','(data, conta_id)'],2,'Igualdade primeiro, ordenação depois.',
   {setup:{indice:3,contaGrande:true},rotulo:'composto',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`p95 ${fmtMs(p95(P.s.lat))}, ${custo(P.cfg).rows} linhas lidas.`}),
  nar:Q('No EXPLAIN, o que denuncia que o índice não evita trabalho?',['Planning Time','Sort grande ou muitos Rows Removed by Filter','Limit'],1,'Trabalho descartado ou ordenado à parte.'),
  devil:Q('Então crio um índice para cada consulta?',['Sim','Não: cada índice custa escrita e manutenção; crie para as consultas dominantes e remova os sem uso','Sim, CONCURRENTLY'],1,'Índice é trade-off leitura × escrita.'),
  explica:'Leia o plano: Seq Scan + Rows Removed by Filter → falta índice seletivo; Index Scan + Sort grande → falta a coluna de ordenação no índice. Para filtro de igualdade + intervalo/ordem + LIMIT, o composto <b>(igualdade, ordem)</b> lê só o necessário.',
  reteste:Q('Plano mostra Index Scan using idx_conta e Sort Method: external merge. O que adicionar?',['Mais memória sempre','A coluna de ordenação no índice','Outro pool'],1,'Evita o sort.'),
  tarefa:{texto:'Com a <b>conta da empresa</b> e <b>50 milhões</b> de linhas, deixe o <b>p95 abaixo de 20 ms</b> em pelo menos <b>30 requisições</b>.',setup:{indice:0,contaGrande:true,linhas:50},
   restricao:c=>c.contaGrande&&c.linhas>=50,check:P=>P.s.reqs>=30&&P.s.lat.length>=30&&p95(P.s.lat)<20,
   dica:'Teste os índices um a um e gere o EXPLAIN do lab. Reinicie o palco depois.',ok:'O composto na ordem certa lê só as 50 entradas necessárias, sem sort.'}},
 {id:'seletividade',nome:'Seletividade e ordem das colunas',curto:'Seletividade',
  main:Q('Índice em (data) com janela de 90 dias numa tabela de 1 ano. Seletivo?',['Muito','Pouco: ~25% das linhas','Depende do pool'],1,'Filtro pouco seletivo: o índice ajuda pouco.',
   {setup:{indice:1,janela:90},rotulo:'(data)',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`${custo(P.cfg).rows.toLocaleString('pt-BR')} linhas lidas.`}),
  nar:Q('Qual coluna é mais seletiva para o extrato de uma pessoa?',['data','conta_id','categoria'],1,'50 linhas de 50 milhões.'),
  devil:Q('O planner escolheu seq scan mesmo com índice. Força o índice com hint?',['Sim','Primeiro entender: se o filtro devolve grande parte da tabela, seq scan é o plano certo','Sim, sempre'],1,'Índice não é sempre mais rápido.'),
  explica:'<b>Seletividade</b> é a fração de linhas que o filtro devolve. Índice vale quando devolve poucas linhas ou evita sort com LIMIT. No composto, a coluna de <b>igualdade</b> vem antes da de <b>intervalo</b>: (data, conta) faz o banco varrer o intervalo inteiro.',
  reteste:Q('(data, conta_id) com janela de 7 dias. É tão ruim quanto com 365?',['Igual','Melhor: o intervalo varrido é menor, mas ainda depende da janela','Pior'],1,'Custo proporcional ao intervalo.'),
  tarefa:{texto:'Para a <b>conta de pessoa</b> com <b>janela de 365 dias</b>, leia <b>no máximo 100 linhas</b> por consulta com <b>p95 abaixo de 5 ms</b> em 30 requisições.',setup:{indice:4,janela:365,contaGrande:false},
   restricao:c=>!c.contaGrande&&c.janela>=365,check:P=>P.s.reqs>=30&&P.s.lat.length>=30&&custo(P.cfg).rows<=100&&p95(P.s.lat)<5,
   dica:'Qual coluna separa melhor os dados? Ela vem primeiro. Reinicie o palco depois.',ok:'Coluna seletiva na frente: o banco vai direto às linhas da conta.'}},
 {id:'nmais1',nome:'N+1 e fetch planejado',curto:'N+1',
  main:Q('Quantas queries o N+1 gera para uma página de 50 lançamentos?',['1','2','51'],2,'1 + 50.',
   {setup:{nmais1:true},rotulo:'N+1',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`${custo(P.cfg).qpr} queries/req; p95 ${fmtMs(p95(P.s.lat))}.`}),
  nar:Q('Como detectar N+1 em teste?',['Olhando a tela','Contando queries (Hibernate statistics / datasource-proxy) e assertando','Pelo tempo de build'],1,'Teste com limite de queries.'),
  devil:Q('FetchType.EAGER na associação não resolve?',['Resolve','Move o custo para todas as consultas que carregam a entidade e pode gerar N+1 do mesmo jeito','Resolve no Hibernate 6'],1,'Planeje o fetch por caso de uso.'),
  explica:'N+1 = acesso a associação lazy em laço. Corrija <b>por caso de uso</b>: JOIN FETCH/@EntityGraph, <code>default_batch_fetch_size</code> ou projeção DTO. Teste com asserção de número de queries.',
  reteste:Q('Página com duas coleções (itens e anexos) via JOIN FETCH. Risco?',['Nenhum','Produto cartesiano e paginação em memória','Deadlock'],1,'Prefira batch fetch ou duas consultas.'),
  tarefa:{texto:'Deixe o <b>p95 abaixo de 5 ms</b> em <b>30 requisições</b> com <b>no máximo 2 queries por requisição</b>, mantendo o índice composto.',setup:{nmais1:true,indice:3},
   restricao:c=>c.indice===3,check:P=>P.s.reqs>=30&&P.s.lat.length>=30&&custo(P.cfg).qpr<=2&&p95(P.s.lat)<5,
   dica:'O índice já está certo. Conte as idas ao banco. Reinicie o palco depois.',ok:'Uma consulta planejada no lugar de 51: menos rede e menos tempo de conexão.'}},
 {id:'pool',nome:'Connection pool e saturação',curto:'Pool',
  main:Q('Pool de 2, 40 req/s, 60 ms por consulta. Conexões necessárias em média?',['0,4','2,4','24'],1,'Little: 40 × 0,06.',
   {setup:{indice:2,contaGrande:true,pool:2,rps:40},rotulo:'pool pequeno',ate:P=>(P.c.to||0)>=3,tempo:12,resultado:P=>`${P.c.to||0} timeouts.`}),
  nar:Q('Hikari pending alto e CPU do banco a 95%. Aumentar o pool?',['Sim','Não: o banco é o gargalo','Sim, dobrar'],1,'Mais conexões, mais contenção.'),
  devil:Q('Pool de 10 por pod com 30 pods. Algum problema?',['Não','300 conexões possíveis num banco de poucos núcleos; some os pools de todas as instâncias','Só se for Oracle'],1,'Pool é por instância; o banco vê a soma.'),
  explica:'Conexões ocupadas ≈ vazão × tempo de uso (Little). Pool pequeno → fila/timeout; pool grande → contenção no banco. A primeira alavanca é reduzir o tempo de uso (query, transação curta); depois dimensionar o pool, somando todas as instâncias.',
  reteste:Q('Query caiu de 60 ms para 1 ms. O que acontece com a necessidade de conexões?',['Igual','Cai 60×','Dobra'],1,'Little de novo.'),
  tarefa:{texto:'Com <b>40 req/s</b> e a <b>conta da empresa</b>, faça as <b>20 últimas requisições</b> sem timeout e com <b>p95 abaixo de 150 ms</b>, com <b>pool ≤ 4</b>.',setup:{indice:2,contaGrande:true,pool:2,rps:40},
   restricao:c=>c.rps>=40&&c.contaGrande&&c.pool<=4,check:P=>{const w=P.w.req||[];return w.length>=20&&!w.includes('fail')&&P.s.lat.length>=30&&p95(P.s.lat)<150},
   dica:'Duas alavancas: quantas conexões, ou quanto tempo cada uma fica ocupada.',ok:'Utilização abaixo da capacidade: a fila some sem inflar o pool.'}},
 {id:'batch',nome:'Batching de escrita',curto:'Batch',
  main:Q('1.000 INSERTs um a um, 1 ms de ida e volta. Quanto só de rede?',['1 ms','~1 s','~20 ms'],1,'1.000 idas.',
   {setup:{importar:true,batch:false,idSeq:false},rotulo:'sem batch',ate:P=>P.s.jobs>=1,tempo:14,resultado:P=>`Import: ${fmtMs(P.s.jobMs)}.`}),
  nar:Q('Por que IDENTITY desliga o batch de INSERT no Hibernate?',['Bug','Precisa do id gerado pelo banco a cada INSERT, antes de seguir','Por segurança'],1,'SEQUENCE com allocationSize resolve.'),
  devil:Q('batch_size=5000 é melhor que 50?',['Sempre','Não necessariamente: memória, locks e tamanho de transação crescem; meça','Sim'],1,'Retorno decrescente.'),
  explica:'Agrupe escritas: <code>hibernate.jdbc.batch_size</code> + <code>order_inserts</code>, com ID por <b>SEQUENCE</b> (pooled). Para cargas grandes, considere COPY/JDBC direto e commits por lote (lab 33).',
  reteste:Q('batch_size ligado e o log mostra 1.000 INSERTs separados. Primeiro suspeito?',['O banco','A estratégia de ID','O pool'],1,'IDENTITY.'),
  tarefa:{texto:'Faça o import de <b>1.000 linhas</b> em <b>menos de 200 ms</b> (modelo), <b>2 vezes</b>.',setup:{importar:true,batch:false,idSeq:false},
   restricao:c=>c.importar,check:P=>P.s.jobs>=2&&P.s.jobMs<200,
   dica:'Uma configuração sozinha não basta.',ok:'Lotes de 50: 20 idas ao banco em vez de 1.000.'}},
 {id:'paginacao',nome:'Paginação OFFSET × keyset',curto:'Paginação',
  main:Q('Página 6.000 (50 por página) com OFFSET e o índice composto certo. Quantas linhas o banco lê?',['50','~300 mil','6.000','A tabela inteira'],1,'OFFSET 299.950 + 50: o índice evita o sort, não o descarte.',
   {setup:{contaGrande:true,pagina:6000,rps:30},rotulo:'OFFSET profundo',ate:P=>P.s.reqs>=20,tempo:10,resultado:P=>`${custo(P.cfg).rows.toLocaleString('pt-BR')} linhas lidas; p95 ${fmtMs(p95(P.s.lat))}.`}),
  nar:Q('Na consulta keyset, de onde vem o ponto de partida?',['Do número da página','Da última chave (data, id) devolvida ao cliente','De um COUNT(*)'],1,'O cursor carrega a última posição vista.'),
  devil:Q('Então keyset em todas as telas paginadas?',['Sim','Não: se o produto exige saltar para página arbitrária e as páginas são poucas, OFFSET é mais simples e suficiente','Sim, e remove o índice'],1,'Keyset troca flexibilidade de navegação por custo constante.'),
  explica:'OFFSET N faz o executor <b>produzir e descartar N linhas</b>: custo cresce com a página e itens pulam/duplicam se a tabela muda entre páginas. <b>Keyset</b> filtra a partir da última chave vista, com ordem única <code>(data, id)</code> coberta pelo índice: custo constante, porém sem salto para página arbitrária.',
  reteste:Q('ORDER BY data DESC com keyset só por data. Dois lançamentos têm a mesma data na virada da página. O que acontece?',['Nada','Um deles pode ser pulado ou repetido: falta desempate por id','Erro de SQL'],1,'A chave de ordenação precisa ser única.'),
  tarefa:{texto:'Conta da <b>empresa</b>, <b>página ≥ 6.000</b>, <b>30 req/s</b>: leia <b>no máximo 100 linhas por consulta</b> com <b>p95 abaixo de 2 ms</b> em 30 requisições, sem voltar para a página 1.',setup:{contaGrande:true,pagina:6000,rps:30,indice:3,keyset:false},
   restricao:c=>c.contaGrande&&c.pagina>=6000&&c.rps>=30,check:P=>P.s.reqs>=30&&P.s.lat.length>=30&&custo(P.cfg).rows<=100&&p95(P.s.lat)<2,
   dica:'O índice está certo. O problema é como a consulta chega na página. Reinicie o palco depois.',ok:'Keyset começa na última chave vista: a página 6.000 custa o mesmo que a primeira.'}}],

diagnostico:[
 Q('Melhor índice para WHERE conta_id = ? ORDER BY data DESC LIMIT 50?',['(data)','(conta_id, data)','(data, conta_id)','Nenhum','Não sei'],1,'',{skill:'indice'}),
 Q('Filtro que devolve 30% da tabela, sem LIMIT. O planner usar seq scan é…',['Bug','Provavelmente correto','Falta de índice','Falta de pool','Não sei'],1,'',{skill:'seletividade'}),
 Q('Lista de 50 itens gera 51 queries. Nome do problema?',['Deadlock','N+1','Cartesiano','Seq scan','Não sei'],1,'',{skill:'nmais1'}),
 Q('Hikari com timeouts e banco a 95% de CPU. Primeira ação?',['Dobrar o pool','Achar e corrigir as queries caras','Reiniciar pods','Cache em tudo','Não sei'],1,'',{skill:'pool'}),
 Q('Com GenerationType.IDENTITY, o batch de INSERT do Hibernate…',['Funciona','É desabilitado','Fica mais rápido','Depende do pool','Não sei'],1,'',{skill:'batch'})],

final:{pergunta:Q('Sem índice, N+1, pool 2, 30 req/s, conta grande e import sem batch. Qual mudança dá o maior ganho primeiro?',['Pool de 50','Índice composto (conta_id, data)','Batch do import','Remover o N+1'],1,'A consulta dominante lê 50 milhões de linhas; nada mais importa enquanto isso não mudar. Depois N+1, pool e batch.',
  {setup:{indice:0,nmais1:true,pool:2,rps:30,contaGrande:true,importar:true,batch:false,idSeq:false},rotulo:'tudo lento',tempo:4}),
 tarefa:{texto:'Com <b>30 req/s</b>, <b>conta da empresa</b> e <b>import ligado</b>, e <b>pool ≤ 10</b>: <b>20 últimas requisições sem timeout</b>, <b>p95 abaixo de 10 ms</b>, <b>no máximo 2 queries por requisição</b> e <b>import abaixo de 200 ms</b>.',
  setup:{indice:0,nmais1:true,pool:2,rps:30,contaGrande:true,importar:true,batch:false,idSeq:false},
  restricao:c=>c.rps>=30&&c.contaGrande&&c.importar&&c.pool<=10,
  check:P=>{const w=P.w.req||[];return w.length>=20&&!w.includes('fail')&&P.s.lat.length>=30&&p95(P.s.lat)<10&&custo(P.cfg).qpr<=2&&P.s.jobs>=1&&P.s.jobMs<200},
  dica:'Ataque na ordem do custo: consulta dominante, idas ao banco, escrita. Depois “Reiniciar palco”.',ok:'Gargalo dominante corrigido primeiro; o pool pequeno virou suficiente.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Exemplos fictícios para treino.',itens:[
  {nome:'1. Extrato lento só para empresas (simples)',passos:[{fase:'Sintoma',d:'p99 alto, média boa.'},{fase:'Diagnóstico',d:'EXPLAIN com conta grande mostra Sort de milhões de linhas.'},{fase:'Correção',d:'(conta_id, data DESC) CONCURRENTLY.'}],fim:'p99 estável.',risco:'Testar só com conta pequena.'},
  {nome:'2. Timeouts de conexão no pico (profissional)',passos:[{fase:'Sintoma',d:'“Connection is not available” às 10h.'},{fase:'Hipótese errada',d:'Subir o pool de 10 para 40: piorou (CPU do banco 100%).'},{fase:'Causa',d:'Transação com chamada HTTP de 800 ms dentro de @Transactional.'},{fase:'Correção',d:'Chamada antes da transação; pool de volta a 10.'}],fim:'Pending zero.',risco:'Tratar pool como acelerador.'},
  {nome:'3. Fechamento noturno (complexo)',passos:[{fase:'Contexto',d:'Import de 5 milhões de lançamentos (hipótese) competindo com o online.'},{fase:'Decisão',d:'SEQUENCE pooled + batch 100; commit a cada 10 mil; pool separado para o batch com 2 conexões.'},{fase:'Trade-off',d:'Índices pesam no INSERT: avaliado criar índice depois da carga em tabela staging.'}],fim:'Janela cumprida sem afetar o online.',risco:'Batch sem limite de concorrência derrubando o p99 do online.'}]}]},
 {tipo:'tabela',titulo:'Fontes (consultadas em 06/12/2026)',head:['Fonte','O que sustenta'],rows:[
  [lnk('PostgreSQL — Using EXPLAIN','https://www.postgresql.org/docs/current/using-explain.html'),'Leitura de planos, ANALYZE, BUFFERS.'],
  [lnk('PostgreSQL 18 — release notes','https://www.postgresql.org/docs/18/release-18.html'),'BUFFERS por padrão com EXPLAIN ANALYZE (PG 18, set/2025). PG 19 saiu em 19/11/2026 (estado em dez/2026).'],
  [lnk('PostgreSQL — Multicolumn indexes','https://www.postgresql.org/docs/current/indexes-multicolumn.html'),'Ordem das colunas no composto.'],
  [lnk('Use The Index, Luke — Paging through results','https://use-the-index-luke.com/sql/partial-results/fetch-next-page'),'Keyset/seek method × OFFSET.'],
  [lnk('PostgreSQL — LIMIT and OFFSET','https://www.postgresql.org/docs/current/queries-limit.html'),'“As linhas puladas por OFFSET ainda precisam ser computadas no servidor”.'],
  [lnk('PostgreSQL — pg_stat_statements','https://www.postgresql.org/docs/current/pgstatstatements.html'),'Métricas por query.'],
  [lnk('HikariCP — About Pool Sizing','https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing'),'Ponto de partida (núcleos × 2 + discos) e por que pool menor costuma ser melhor.'],
  [lnk('Hibernate ORM — Batching','https://docs.jboss.org/hibernate/orm/current/userguide/html_single/Hibernate_User_Guide.html#batch'),'batch_size, order_inserts, IDENTITY desabilita batch de INSERT.']],nota:'O modelo de custo do palco é hipotético. Números reais dependem de hardware, cache e dados: meça.'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> JPA e transações (lab 5), SQL.','<b>Este lab:</b> plano → índice e seletividade → paginação keyset → N+1 → batch → pool e saturação → métricas.','<b>Contrato:</b> cursor opaco na API (Design de APIs, lab 11).','<b>Vizinhos:</b> Concorrência e locks (lab 16): espera por lock também ocupa conexão.','<b>Depois:</b> Migrations e CDC (lab 19, CREATE INDEX CONCURRENTLY e réplicas), Cache (lab 20), Performance Engineering (lab 30), Batch (lab 33).']}]
};
})();
