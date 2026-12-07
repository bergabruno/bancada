/* Tema: Evolução de schema, migrations e CDC — expand-contract, migração sem parada, backfill, réplicas, CDC (Debezium) e riscos de dual write. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const FASES=['só nome','expand: + nome_completo','backfill','contract: DROP nome'];
const TOTAL=200000;

/* ---------- simulação ----------
   Tabela cliente (fictícia) com 200 mil linhas. Objetivo: trocar a coluna nome por nome_completo sem parar o serviço.
   App v1 só conhece nome; App v2 grava as duas colunas (até o contract) e lê a nova se a flag leNova estiver ligada.
   Roteamento, falhas de publicação e alternância de leituras usam acumuladores determinísticos. Lag de réplica: 0,2 s + lote/20 s
   enquanto o backfill roda (modelo HIPOTÉTICO). */
const acc=(P,k,pct)=>{const a=P.s.acc;a[k]=(a[k]||0)+pct/100;if(a[k]>=1-1e-9){a[k]-=1;return true}return false};
const lag=P=>.2+(P.cfg.fase>=2&&P.s.bf<1?P.cfg.lote/20:0);
const ordemOk=P=>P.s.fases.join('')==='0123';
function req(P){const c=P.cfg,s=P.s;s.n++;P.count('req');const v2=acc(P,'v2',c.pctV2);const app=v2?'v2':'v1';s.cnt[app]=(s.cnt[app]||0)+1;const escrita=s.cnt[app]%2===1;
 const fim=(k,ev)=>{if(k==='fail'){P.count('erro');P.flash(app,'alert')}else if(k==='mid')P.count('nulo');else s.ok++;P.win('req',k);if(ev)evento(P,app)};
 P.send('cli',app,'ok',()=>{
  if(escrita){
   if(!v2&&c.fase>=3){P.send(app,'db','fail',()=>{P.log('erro',{msg:'column "nome" does not exist'});fim('fail')});return}
   if(v2&&c.fase===0){P.send(app,'db','fail',()=>{P.log('erro',{msg:'column "nome_completo" does not exist'});fim('fail')});return}
   if(!v2&&c.fase>=1&&s.bf>=1)s.semNC++;
   s.ultEscritaV2=v2?P.t:s.ultEscritaV2;P.send(app,'db','ok',()=>fim('ok',true));return}
  /* leitura */
  if(!v2){P.send(app,'db',c.fase>=3?'fail':'ok',()=>fim(c.fase>=3?'fail':'ok'));return}
  const usaNova=c.leNova;
  if(!usaNova&&c.fase>=3){P.send(app,'db','fail',()=>fim('fail'));return}
  if(usaNova&&c.fase===0){P.send(app,'db','fail',()=>fim('fail'));return}
  let k='ok';if(usaNova){s.alt=!s.alt;if((s.alt&&s.bf<1)||(!s.alt&&s.semNC>0))k='mid';else s.novas++}
  if(c.lerReplica){const lg=lag(P),velha=lg>1;P.send(app,'rep',velha?'fail':k,()=>{if(velha){P.count('stale');P.log('leitura-velha',{lag:lg});P.win('req','fail');return}fim(k)});return}
  P.send(app,'db',k,()=>fim(k))})}
function evento(P,app){const c=P.cfg,s=P.s;const semNome=c.fase>=3;
 const entrega=(via)=>{if(semNome&&!c.tolerante){P.count('div');s.consErr++;P.flash('busca','alert');P.log('consumidor-quebrou',{campo:'nome'});return}
  const id=s.n;s.recebidos[id]=(s.recebidos[id]||0)+1;if(s.recebidos[id]>1){P.count('div');P.log('evento-duplicado',{via})}else s.evOk++};
 if(c.cdc)P.send('db','cdc','ok',()=>P.send('cdc','kafka','ok',()=>P.send('kafka','busca',semNome&&!c.tolerante?'fail':'ok',()=>entrega('cdc'))));
 if(c.dualWrite){const perde=acc(P,'pub',c.falhaPub);
  P.send(app==='v2'?'v2':'cli','kafka',perde?'fail':'mid',()=>{if(perde){P.count('div');s.perdidos++;P.log('publicacao-perdida',{});return}P.send('kafka','busca','ok',()=>entrega('dual'))})}}

const palco={
 nodes:[
  {id:'v1',label:'App v1',x:.36,y:.16},{id:'mig',label:'Flyway',x:.62,y:.16},{id:'busca',label:'Busca',x:.88,y:.16},
  {id:'cli',label:'Tráfego',x:.1,y:.5},{id:'db',label:'Primário',x:.62,y:.5},{id:'rep',label:'Réplica',x:.88,y:.5},
  {id:'v2',label:'App v2',x:.36,y:.84},{id:'cdc',label:'Debezium',x:.62,y:.84},{id:'kafka',label:'Kafka',x:.88,y:.84}],
 edges:[{from:'cli',to:'v1'},{from:'cli',to:'v2'},{from:'v1',to:'db'},{from:'v2',to:'db'},{from:'mig',to:'db'},{from:'db',to:'rep',dash:true},
  {from:'v2',to:'rep',dash:true,show:c=>c.lerReplica},{from:'db',to:'cdc',show:c=>c.cdc},{from:'cdc',to:'kafka',show:c=>c.cdc},
  {from:'kafka',to:'busca',bend:-.2},{from:'v2',to:'kafka',dash:true,bend:.2,show:c=>c.dualWrite}],
 defaults:{fase:1,pctV2:100,leNova:false,lote:5,lerReplica:false,cdc:true,dualWrite:false,falhaPub:20,tolerante:true},
 controls:[
  {type:'range',key:'fase',label:'Schema (migrations aplicadas)',min:0,max:3,fmt:v=>FASES[v]},
  {type:'range',key:'pctV2',label:'Tráfego no App v2',min:0,max:100,step:25,fmt:v=>v+'%'},
  {type:'toggle',key:'leNova',label:'Flag: v2 lê nome_completo'},
  {type:'range',key:'lote',label:'Lote do backfill',min:1,max:50,fmt:v=>v+' mil linhas'},
  {type:'toggle',key:'lerReplica',label:'v2 lê da réplica logo após gravar'},
  {type:'toggle',key:'cdc',label:'CDC (Debezium lê o WAL)'},
  {type:'toggle',key:'dualWrite',label:'Dual write (app grava e publica)'},
  {type:'range',key:'falhaPub',label:'Publicações que falham',min:0,max:50,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'tolerante',label:'Consumidor tolera campo ausente'}],
 presets:[
  {label:'Expand em andamento (saudável)',cfg:{}},
  {label:'Big-bang: v2 antes da migration',cfg:{fase:0,pctV2:50}},
  {label:'Contract com v1 no ar',cfg:{fase:3,pctV2:50,leNova:true}},
  {label:'Lê a nova antes do backfill',cfg:{fase:1,pctV2:100,leNova:true}},
  {label:'Backfill em lotes gigantes',cfg:{fase:2,lote:50,lerReplica:true}},
  {label:'Dual write',cfg:{cdc:false,dualWrite:true,falhaPub:20}},
  {label:'Consumidor rígido no contract',cfg:{fase:3,pctV2:100,leNova:true,tolerante:false}}],
 counters:[
  {key:'erro',label:'Erros de schema',tone:'fail'},
  {key:'perda',label:'Dados perdidos no DROP',tone:'fail'},
  {key:'nulo',label:'Leituras com NULL',tone:'mid'},
  {key:'stale',label:'Leituras velhas (réplica)',tone:'fail'},
  {key:'div',label:'Busca divergente',tone:'fail'},
  {key:'bfC',label:'Backfill',get:P=>Math.round(P.s.bf*100)+'% · lag '+lag(P).toFixed(1)+'s',dep:['req']}],
 windows:[{key:'req',label:'Últimas requisições',size:20}],
 legend:[['ok','requisição correta'],['mid','NULL lido ou publicação direta pelo app'],['fail','erro de schema, leitura velha ou evento perdido'],['mute','—']],
 configNome:'Flyway + application.yml + Debezium (simulação)',
 init(P){const c=P.cfg;return {acc:{},cnt:{},n:0,ok:0,bf:c.fase>=3?1:0,semNC:0,alt:false,novas:0,ultEscritaV2:-9,fases:[c.fase],evOk:0,perdidos:0,consErr:0,recebidos:{},perdaReg:c.fase>=3}},
 tick(P,dt){const c=P.cfg,s=P.s;
  if(c.fase!==s.fases[s.fases.length-1]){s.fases.push(c.fase);P.log('migration',{fase:c.fase});P.send('mig','db',c.fase===3&&s.bf<1?'fail':'mid')}
  if(c.fase>=2&&s.bf<1){s.bf=Math.min(1,s.bf+(dt||0)*c.lote*1000/TOTAL);if(s.bf>=1)P.log('backfill-concluido',{})}
  if(c.fase>=3&&s.bf<1&&!s.perdaReg){s.perdaReg=true;P.count('perda');P.flash('db','alert');P.log('drop-antes-do-backfill',{linhas:Math.round((1-s.bf)*TOTAL)})}
  P.every('req',.5,()=>req(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cli',{st:'on',sub:(100-c.pctV2)+'% v1 · '+c.pctV2+'% v2'});
  P.node('v1',{st:c.pctV2===100?'off':c.fase>=3?'alert':'on',sub:c.pctV2===100?'desligado':'lê/grava nome'});
  P.node('v2',{st:c.pctV2===0?'off':c.fase===0?'alert':'on',sub:c.leNova?'lê nome_completo':'lê nome'});
  P.node('mig',{st:'mid',sub:'V'+(c.fase+1)});
  P.node('db',{st:P.c.perda?'alert':'on',sub:FASES[c.fase].split(':')[0]});
  P.node('rep',{st:lag(P)>1?'alert':'on',sub:'lag '+lag(P).toFixed(1)+' s'});
  P.node('cdc',{st:c.cdc?'on':'off',sub:c.cdc?'lê o WAL':'desligado'});
  P.node('kafka',{st:c.cdc||c.dualWrite?'on':'off',sub:c.dualWrite&&c.cdc?'2 fontes':c.dualWrite?'via app':c.cdc?'via CDC':'—'});
  P.node('busca',{st:P.c.div?'alert':'on',sub:s.evOk+' eventos'})},
 configText(c){const mig=[
  '-- V1__cliente.sql\nCREATE TABLE cliente (id bigint PRIMARY KEY, nome text NOT NULL);',
  '-- V2__expand_nome_completo.sql (só metadado: coluna nullable, sem default)\nALTER TABLE cliente ADD COLUMN nome_completo text;',
  '-- V3: backfill em lotes (job/Java migration, fora de uma transação gigante)\nUPDATE cliente SET nome_completo = nome\n WHERE id IN (SELECT id FROM cliente WHERE nome_completo IS NULL\n              ORDER BY id LIMIT '+c.lote*1000+');   -- repetir até 0 linhas',
  '-- V4__contract.sql (só depois de 100% v2 e backfill 100%)\nALTER TABLE cliente DROP COLUMN nome;'];
  return ['# Migração expand-contract (simulação)',mig.slice(0,c.fase+1).join('\n\n'),'',
   'app:','  trafego_v2: '+c.pctV2+'%','  feature_flag_le_nome_completo: '+c.leNova,'  leitura_apos_escrita_na_replica: '+c.lerReplica,
   'debezium:','  ativo: '+c.cdc,'  connector.class: io.debezium.connector.postgresql.PostgresConnector','  plugin.name: pgoutput',
   'dual_write_no_app: '+c.dualWrite+'   # grava no banco E publica no Kafka','falha_de_publicacao: '+c.falhaPub+'%',
   'consumidor_busca:','  tolera_campo_ausente: '+c.tolerante].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Schema: <b>${FASES[c.fase]}</b>. Tráfego: ${100-c.pctV2}% v1 / ${c.pctV2}% v2. Backfill ${Math.round(s.bf*100)}%.`);
  if(P.c.erro)t.push(`<b>${P.c.erro}</b> erro(s) de schema: alguma versão do app usa uma coluna que não existe.`);
  if(P.c.perda)t.push('<b>DROP antes do backfill</b>: valores que só estavam em nome foram perdidos.');
  if(P.c.nulo)t.push(`<b>${P.c.nulo}</b> leitura(s) com NULL em nome_completo.`);
  if(P.c.stale)t.push(`<b>${P.c.stale}</b> leitura(s) velhas: lag da réplica ${lag(P).toFixed(1)} s.`);
  if(s.perdidos)t.push(`${s.perdidos} evento(s) nunca chegaram à busca (dual write).`);
  if(s.consErr)t.push(`${s.consErr} evento(s) quebraram o consumidor (campo nome sumiu).`);
  t.push(`Fases percorridas desde o último reinício: ${s.fases.join(' → ')}.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Migration versionada','Script de mudança de schema numerado, aplicado uma vez e registrado (Flyway, Liquibase).','O histórico fica numa tabela (flyway_schema_history). Migration aplicada não se edita: corrige-se com uma nova. Em deploy contínuo, a migration roda antes ou junto da nova versão, enquanto a antiga ainda atende.','Livro de atas: não se apaga, acrescenta-se.'],
 ['Expand-contract (parallel change)','Mudar em fases em que versões antigas e novas do app funcionam com o schema de cada momento.','Expand (adiciona, compatível) → migra dados e código → contract (remove o velho). Cada fase é um deploy reversível. Custa mais deploys e mais tempo.','Construir a ponte nova ao lado da velha antes de demolir.'],
 ['Backfill','Preencher dados novos a partir dos antigos para linhas existentes.','Em lotes pequenos, com pausa, idempotente (WHERE nome_completo IS NULL) e retomável. Lote grande = transação longa, locks, bloat e lag de réplica.','Mudar de casa caixa por caixa, sem bloquear a rua.'],
 ['Locks de DDL','Alguns ALTER TABLE pegam lock forte e podem reescrever a tabela.','No PostgreSQL, ADD COLUMN nullable sem default (e, desde o PG 11, com default constante) é só metadado; SET NOT NULL varre a tabela (use CHECK NOT VALID + VALIDATE); CREATE INDEX comum bloqueia escrita (use CONCURRENTLY). Configure lock_timeout para não enfileirar o tráfego atrás do DDL.','Fechar uma faixa da estrada, não a estrada inteira.'],
 ['Read replica','Cópia do primário atualizada por replicação (no PostgreSQL, streaming do WAL).','Replicação assíncrona tem lag: ler da réplica logo após gravar pode devolver o dado antigo (viola read-your-writes). Escritas pesadas (backfill) aumentam o lag.','Jornal impresso: chega, mas com atraso.'],
 ['CDC (Change Data Capture)','Capturar mudanças do log do banco e publicá-las como eventos.','Debezium lê o WAL (PostgreSQL, via replication slot com pgoutput) ou o redo log (Oracle, via LogMiner) e publica no Kafka. O evento só existe se o commit existiu. Custos: slot retém WAL se o conector parar; eventos expõem o schema interno da tabela.','Câmera no caixa: registra tudo o que de fato passou.'],
 ['Dual write','A aplicação grava no banco e publica no broker, duas operações sem transação comum.','Uma pode falhar sem a outra: evento perdido ou evento de algo que sofreu rollback. Alternativas: CDC, ou Outbox (gravar o evento numa tabela na mesma transação e publicar depois, lab 25).','Avisar duas pessoas por canais diferentes e torcer para as duas ouvirem.'],
 ['Evolução de schema de eventos','Mudanças no formato do evento sem quebrar consumidores.','Adicionar campo opcional é compatível; remover ou renomear quebra quem lê. Com CDC, renomear coluna muda o evento. Use contrato próprio (Outbox com payload estável) ou tolerância a campos ausentes e Schema Registry com regra de compatibilidade (lab 24).','Mudar a etiqueta da caixa: quem procura pela etiqueta velha não acha.']];

window.TEMA={
id:'migrations-cdc',titulo:'Evolução de schema, migrations e CDC',curto:'Migrations e CDC',alvo:4,
premissa:'Nível assumido: intermediário (SQL, Flyway, Kafka básico, deploy com rolling update). Referência: PostgreSQL e Debezium. Tabela, apps e números fictícios; o lag da réplica segue um modelo hipotético.',
palco,
inicio:{titulo:'Mudar o banco com o avião voando',
 lead:'Num rolling deploy, a versão nova e a antiga do app rodam juntas por minutos ou horas, contra o mesmo banco. Renomear uma coluna “de uma vez” quebra uma delas. Este lab treina a sequência expand → migrar → contract, o backfill que não derruba a réplica e a forma de propagar mudanças sem dual write.',
 pontos:[['A propriedade','Durante toda a migração: nenhuma requisição falha por schema, nenhum dado se perde e consumidores continuam corretos.'],
  ['A sequência','Expand (coluna nova, nullable) → v2 grava nas duas → backfill em lotes → v2 lê a nova (flag) → 100% v2 → contract (DROP).'],
  ['Propagação','CDC lê o log do banco; dual write no app perde eventos. Outbox é a alternativa quando o evento precisa de contrato próprio.'],
  ['Limites','Estratégias de deploy (canary, blue-green) no lab 31; Outbox e Saga no 25; Schema Registry e DLQ no 24.']]},
labIntro:'Avance o slider de schema uma fase por vez e acompanhe as versões do app. Para a prova de ordem, use “Reiniciar palco” na fase 0 e caminhe até a 3.',

context:[
 {titulo:'Big-bang: deploy da v2 antes da migration',cfg:{fase:0,pctV2:50},texto:'Metade do tráfego já está na v2, que grava nome_completo. A coluna ainda não existe.',olhe:'tokens vermelhos saindo do App v2 e “Erros de schema”.',foco:['v2','db']},
 {titulo:'Expand: coluna nova, compatível',cfg:{fase:1,pctV2:50},texto:'ADD COLUMN nullable é só metadado no PostgreSQL. v1 ignora a coluna; v2 grava nas duas e ainda lê a antiga.',olhe:'tudo azul com as duas versões no ar.',foco:['mig','db']},
 {titulo:'Ler a nova cedo demais',cfg:{fase:1,pctV2:100,leNova:true},texto:'A flag da v2 passa a ler nome_completo, mas as linhas antigas ainda estão vazias.',olhe:'leituras violeta (NULL).',foco:['v2']},
 {titulo:'Backfill e a réplica',cfg:{fase:2,pctV2:100,lote:50,lerReplica:true},texto:'Backfill em lotes de 50 mil gera WAL demais: a réplica atrasa e a v2, que lê da réplica logo após gravar, vê dado velho.',olhe:'o lag no nó Réplica e “Leituras velhas”. Diminua o lote.',foco:['db','rep']},
 {titulo:'Contract com a v1 ainda no ar',cfg:{fase:3,pctV2:50,leNova:true},texto:'DROP COLUMN nome com metade do tráfego na v1: toda requisição da v1 falha.',olhe:'erros vindos do App v1.',foco:['v1','db']},
 {titulo:'Propagar a mudança: CDC × dual write',cfg:{cdc:false,dualWrite:true,falhaPub:20},texto:'O app grava no banco e publica no Kafka. 20% das publicações falham depois do commit: a busca fica para trás para sempre. Ligue o CDC e desligue o dual write.',olhe:'tokens vermelhos do App v2 para o Kafka e “Busca divergente”.',foco:['v2','kafka','cdc']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Por que existe','<p>Deploy sem janela de manutenção significa versões diferentes do código convivendo com um único schema. Toda mudança de schema precisa ser compatível com a versão anterior e com a seguinte.</p>'],
  ['A sequência completa (renomear coluna)','<ol><li>V2: ADD COLUMN nome_completo (nullable).</li><li>Deploy v2: grava nas duas colunas, lê a antiga.</li><li>Backfill em lotes até não sobrar NULL.</li><li>Flag: v2 lê a nova (reversível sem deploy).</li><li>100% do tráfego na v2; v1 desligada.</li><li>Deploy v3: deixa de gravar a antiga.</li><li>V4: DROP COLUMN nome (e só então NOT NULL na nova, via CHECK NOT VALID + VALIDATE).</li></ol><p class="muted">No palco, a v2 para de gravar a antiga automaticamente no contract.</p>'],
  ['Rollback','<p>Até o contract, voltar para a v1 é seguro: a coluna antiga continua completa porque a v2 grava nas duas. Depois do DROP, rollback de código não traz o dado de volta: contract é o ponto sem volta, por isso vem por último e separado.</p>'],
  ['Flyway na prática (Flyway 13.x, dez/2026)','<ul><li>Arquivos <code>V&lt;versão&gt;__descricao.sql</code>, aplicados em ordem e registrados em <code>flyway_schema_history</code> com checksum. Editar uma migration já aplicada faz o <code>validate</code> falhar: corrija com outra migration.</li><li>No Spring Boot, o Flyway roda na subida da aplicação. Com vários pods, o lock do Flyway garante que só um migra, mas a subida fica refém da migration: muitos times rodam as migrations num job/initContainer antes do rollout.</li><li>Cada migration roda numa transação (PostgreSQL tem DDL transacional). <code>CREATE INDEX CONCURRENTLY</code> não pode rodar em transação: use um arquivo de configuração do script (<code>V8__idx.sql.conf</code> com <code>executeInTransaction=false</code>) e, segundo a documentação do Flyway, <code>flyway.postgresql.transactional.lock=false</code>.</li><li>Backfill grande não deve ser uma migration única dentro de transação: prefira job em lotes (ou Java migration com commits por lote, fora de transação).</li></ul>'],
  ['CDC na prática','<p>Debezium cria um replication slot no PostgreSQL (plugin pgoutput) e faz snapshot inicial + streaming. Monitore o tamanho do WAL retido pelo slot: conector parado por dias pode encher o disco do primário. No Oracle, o conector usa LogMiner (ou XStream).</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Migration big-bang com janela','Sistema interno com janela de manutenção aceitável, tabela pequena.','Serviço 24×7 com rolling deploy.','Simples e rápido; exige parada e rollback difícil.'],
   ['Expand-contract','Serviço sem parada, várias réplicas do app, rolling/canary.','Protótipo descartável.','Zero downtime e rollback seguro; mais deploys, código temporário e disciplina.'],
   ['Backfill em lotes pequenos','Tabelas grandes com réplicas e tráfego.','Tabela minúscula (um UPDATE resolve).','Menos lock e lag; demora mais e precisa ser retomável.'],
   ['CDC (Debezium)','Propagar mudanças de tabelas para outros sistemas sem tocar no código; replicar para busca/analytics.','O evento precisa de semântica de negócio estável e independente da tabela.','Não perde commit; acopla consumidores ao schema interno e exige operar conector e slot.'],
   ['Outbox','Evento de domínio com contrato próprio, gravado na mesma transação.','Só replicar tabela para um índice de busca (CDC basta).','Contrato estável; tabela extra e relay (às vezes o próprio CDC lendo a outbox).'],
   ['Dual write no app','Quase nunca para dados que precisam ficar consistentes.','Sempre que perda ou evento fantasma importa.','Simples de escrever; inconsistência silenciosa.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['DDL que trava a tabela','<p>ALTER que reescreve ou pega ACCESS EXCLUSIVE espera transações longas terminarem e, enquanto espera, bloqueia todo o tráfego atrás dele. Mitigação: <code>SET lock_timeout = \'3s\'</code> e retry; operações online (CONCURRENTLY, NOT VALID).</p>'],
   ['Backfill que derruba a réplica','<p>UPDATE de milhões de linhas numa transação: lag de réplica, bloat, lock. Mitigação: lotes pequenos, pausa entre lotes, monitorar lag e parar se passar do limite.</p>'],
   ['Slot de replicação órfão','<p>Conector Debezium parado mantém o slot e o WAL cresce até encher o disco. Monitore <code>pg_replication_slots</code> e configure <code>max_slot_wal_keep_size</code>.</p>'],
   ['Evento acoplado à tabela','<p>Renomear coluna muda o evento do CDC e quebra consumidores. Mitigação: contrato via outbox, consumidores tolerantes, Schema Registry com regra de compatibilidade.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'O que fazer em cada situação?',itens:[
   ['Renomear coluna em serviço 24×7 com 6 pods','Expand-contract','v1 e v2 coexistem durante o rollout.'],
   ['Manter índice de busca atualizado a partir da tabela de clientes','CDC','Não perde commits e não exige mudar o app.'],
   ['Publicar “PagamentoAprovado” para outros times','Outbox','Contrato de negócio estável, independente da tabela.'],
   ['Ferramenta interna, tabela de 500 linhas, uso só em horário comercial','Migration simples com janela','Expand-contract seria custo sem benefício.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'tabela',titulo:'Problema e requisitos',head:['Item','Conteúdo'],rows:[
   ['Problem Statement','Trocar nome por nome_completo na tabela de clientes do banco fictício, sem parada e mantendo a busca sincronizada.'],
   ['Funcionais','Cadastro e consulta de clientes; busca por nome atualizada.'],
   ['Não funcionais','Zero erro por schema durante a migração; lag de réplica &lt; 1 s (hipótese); busca atualizada em &lt; 5 s.'],
   ['Constraints','200 mil linhas (no palco; na vida real, mais), réplicas de leitura, rolling deploy, consumidores de outros times.']]},
  {tipo:'html',titulo:'Capacity Estimation (premissas explícitas)',html:'<p>Premissas hipotéticas: 20 milhões de linhas, 300 bytes de WAL por linha atualizada, réplica aplica 20 MB/s com folga.</p><ul><li>WAL total do backfill: 20.000.000 × 300 B = <b>6 GB</b>.</li><li>A 20 MB/s: 6.000 MB ÷ 20 ≈ <b>300 s</b> de aplicação na réplica no mínimo.</li><li>Lote de 5 mil linhas = 1,5 MB de WAL ≈ 75 ms de réplica; com pausa de 100 ms entre lotes, o lag fica abaixo de 1 s.</li><li>Tempo total: 20 M ÷ 5 mil = 4.000 lotes × ~175 ms ≈ <b>12 min</b>.</li></ul><p class="muted">Conclusão: lote pequeno com pausa troca minutos de backfill por réplica saudável.</p>'},
  {tipo:'acordeao',titulo:'Arquitetura e análise',itens:[
   ['Architecture','<p>Flyway aplica expand antes do deploy; job de backfill separado; flag para leitura; contract em release posterior. Debezium → Kafka → indexador de busca.</p>'],
   ['Communication','<p>Escrita/leitura síncronas no app; propagação para busca assíncrona (tolerável alguns segundos).</p>'],
   ['Data Strategy','<p>Coluna nova nullable; backfill idempotente; NOT NULL só no fim; leitura que exige read-your-writes vai ao primário.</p>'],
   ['Failure Analysis','<p>Deploy falha no meio → rollback para v1 é seguro até o contract. Backfill cai → retoma (WHERE IS NULL). Conector cai → slot segura o WAL, retoma do offset.</p>'],
   ['Scalability','<p>Backfill com throttling por lag; particionar por faixa de id para paralelizar com cuidado.</p>'],
   ['Security','<p>Eventos de CDC carregam a linha inteira: filtre colunas sensíveis (column.exclude.list) e mascare dados pessoais (lab 14).</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Big-bang','Expand-contract','CDC','Outbox','Dual write'],rows:[
   ['Disponibilidade na mudança','Parada','Sem parada','—','—','—'],
   ['Perde eventos','—','—','Não','Não','Sim'],
   ['Contrato do evento','—','—','Acoplado à tabela','Próprio','Próprio'],
   ['Custo operacional','Baixo','Mais deploys','Conector + slot','Tabela + relay','Baixo, com risco']]},
  {tipo:'html',titulo:'Decision Record (ADR curto)',html:'<p><b>Decisão:</b> expand-contract em 4 migrations e 3 deploys; backfill em lotes de 5 mil com pausa e parada automática se lag &gt; 1 s; leitura após escrita no primário; Debezium para a busca, com consumidores tolerantes a campo ausente; eventos para outros times via outbox.</p><p><b>Rejeitado:</b> RENAME COLUMN direto (quebra v1 no rollout) e dual write (perde eventos).</p>'}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Migration aplicada × compatível','Aplicar com sucesso não significa que a versão antiga do app continua funcionando.'],
  ['Rollback de código × rollback de dados','Voltar o deploy não desfaz um DROP.'],
  ['CDC × Outbox','CDC publica mudanças de tabela; Outbox publica eventos de negócio (e pode usar CDC para ler a tabela outbox).'],
  ['Réplica × backup','Réplica replica também o erro (DROP replica). Backup é outra coisa (lab 29).'],
  ['Lag × perda','Lag atrasa; perda não volta. Dual write perde; réplica atrasa.']]},
 {tipo:'tabela',titulo:'Como testar e observar',head:['Evidência','Como obter'],rows:[
  ['Compatibilidade','Pipeline roda a suíte da versão N−1 contra o schema N (Testcontainers + Flyway).'],
  ['DDL seguro','Lint de migrations (ex.: proibir RENAME/DROP fora de release de contract; exigir CONCURRENTLY em índice).'],
  ['Backfill','Contador de NULLs restantes, linhas/s, lag da réplica (pg_stat_replication.replay_lag).'],
  ['CDC','Lag do conector, tamanho do WAL retido no slot, contagem banco × busca por amostragem.']]}],

passosCfg:{fase:0,pctV2:0},
passos:[
 {titulo:'Expand → contract',intro:'Cada passo é um deploy ou migration separado e reversível até o contract.',passos:[
  {t:'Estado inicial',d:'Só a coluna nome; 100% v1.',foco:['v1','db']},
  {t:'Expand',d:'Flyway aplica ADD COLUMN nullable. Metadado: sem reescrever a tabela.',foco:['mig','db'],caminho:['mig','db'],cfg:{fase:1},code:'-- V2__expand_nome_completo.sql\nSET lock_timeout = \'3s\';\nALTER TABLE cliente ADD COLUMN nome_completo text;'},
  {t:'Deploy da v2',d:'v2 grava nas duas colunas e lê a antiga. v1 e v2 convivem.',foco:['v2','db'],caminho:['cli','v2','db'],cfg:{fase:1,pctV2:50},code:'cliente.setNome(n);\ncliente.setNomeCompleto(n);   // grava nas duas até o contract'},
  {t:'Backfill',d:'Lotes pequenos, idempotentes, com pausa. Acompanhe o lag.',foco:['db','rep'],caminho:['db','rep'],cfg:{fase:2,pctV2:100},tipo:'mid',code:"do {\n  n = jdbc.update(\"UPDATE cliente SET nome_completo = nome WHERE id IN \" +\n    \"(SELECT id FROM cliente WHERE nome_completo IS NULL ORDER BY id LIMIT 5000)\");\n  Thread.sleep(100);\n} while (n > 0);"},
  {t:'Flag de leitura',d:'Com backfill a 100% e só v2 no ar, liga a leitura da coluna nova. Reversível sem deploy.',foco:['v2'],cfg:{fase:2,pctV2:100,leNova:true}},
  {t:'Contract',d:'DROP da coluna antiga. Ponto sem volta: só depois de dias estáveis.',foco:['mig','db'],caminho:['mig','db'],cfg:{fase:3,pctV2:100,leNova:true},tipo:'fail',code:'-- V4__contract.sql\nALTER TABLE cliente DROP COLUMN nome;'}]},
 {titulo:'Réplica e read-your-writes',passos:[
  {t:'Escrita no primário',d:'v2 grava o novo nome.',foco:['v2','db'],caminho:['v2','db']},
  {t:'WAL para a réplica',d:'Replicação assíncrona: o dado chega depois.',foco:['rep'],caminho:['db','rep'],tipo:'mid'},
  {t:'Leitura imediata na réplica',d:'Se o lag passa do tempo entre gravar e ler, o usuário vê o nome antigo.',foco:['rep'],caminho:['v2','rep'],tipo:'fail'},
  {t:'Opções',d:'Ler do primário após escrita (por sessão ou janela de tempo), esperar o LSN na réplica, ou aceitar o atraso explicitamente.',foco:['db']}]},
 {titulo:'CDC × dual write',passos:[
  {t:'Dual write',d:'Commit no banco, depois publish no Kafka. Se o publish falha, ninguém fica sabendo.',foco:['v2','kafka'],caminho:['v2','kafka'],tipo:'fail',code:'repo.save(cliente);          // commit\nkafka.send("clientes", ev);  // pode falhar depois do commit'},
  {t:'CDC',d:'Debezium lê o WAL pelo replication slot: só commits viram eventos, na ordem.',foco:['db','cdc','kafka'],caminho:['db','cdc','kafka'],code:'{"name":"clientes-cdc","config":{\n  "connector.class":"io.debezium.connector.postgresql.PostgresConnector",\n  "plugin.name":"pgoutput","table.include.list":"public.cliente",\n  "column.exclude.list":"public.cliente.cpf"}}'},
  {t:'Consumidor',d:'Indexa na busca. No contract, o campo nome some do evento: consumidor rígido quebra.',foco:['busca'],caminho:['kafka','busca']},
  {t:'Outbox, quando o evento é de negócio',d:'Grave o evento numa tabela outbox na mesma transação e publique pelo CDC dessa tabela: contrato estável e sem dual write (lab 25).',foco:['cdc']}]}],

cenarios:[
 Q('v2 vai para 50% do tráfego antes da migration que cria nome_completo. O que acontece?',['Nada, o Hibernate cria a coluna','Escritas da v2 falham','Só leituras falham','A v1 quebra'],1,'A v2 referencia uma coluna inexistente.',
  {titulo:'Big-bang',situacao:'Schema na fase 0, 50% na v2.',skill:'expand',setup:{fase:0,pctV2:50},rotulo:'v2 antes da migration',ate:P=>(P.c.erro||0)>=3,tempo:10,resultado:P=>`${P.c.erro||0} erro(s) de schema.`,
   erros:['Confiar em ddl-auto=update em produção.','Rodar migration depois do deploy.']}),
 Q('Expand aplicado, v1 e v2 meio a meio. Algum erro?',['Sim, v1 quebra','Não: v1 ignora a coluna nova','Sim, v2 quebra'],1,'Adicionar coluna nullable é compatível com a versão antiga.',
  {titulo:'Expand compatível',situacao:'Fase 1, 50% v2.',skill:'expand',setup:{fase:1,pctV2:50},rotulo:'expand',ate:P=>P.s.n>=16,tempo:10,resultado:P=>`${P.c.erro||0} erro(s) em ${P.s.n} requisições.`,
   erros:['Usar SELECT * com mapeamento posicional (quebra até com coluna nova).']}),
 Q('Flag de leitura ligada antes do backfill. O que a v2 devolve para clientes antigos?',['O nome','NULL','Erro'],1,'A coluna existe, mas está vazia nas linhas antigas.',
  {titulo:'Leitura cedo demais',situacao:'Fase 1, 100% v2, leNova ligada.',skill:'backfill',setup:{fase:1,pctV2:100,leNova:true},rotulo:'lê antes do backfill',ate:P=>(P.c.nulo||0)>=3,tempo:10,resultado:P=>`${P.c.nulo||0} leitura(s) com NULL.`,
   erros:['Fallback “se null, lê a antiga” esquecido no código e nunca removido.']}),
 Q('Backfill com lotes de 50 mil e v2 lendo da réplica logo após gravar. O que aparece?',['Nada','Leituras velhas por lag da réplica','Deadlock','Erro de schema'],1,'Lotes grandes geram WAL demais; a réplica fica para trás.',
  {titulo:'Lote gigante',situacao:'Fase 2, lote 50 mil, leitura na réplica.',skill:'backfill',setup:{fase:2,pctV2:100,lote:50,lerReplica:true},rotulo:'lote 50 mil',ate:P=>(P.c.stale||0)>=2,tempo:10,resultado:P=>`${P.c.stale||0} leitura(s) velha(s); lag ${lag(P).toFixed(1)} s.`,
   erros:['Rodar o backfill como uma migration Flyway única dentro de transação.']}),
 Q('DROP COLUMN nome com 50% do tráfego ainda na v1. Resultado?',['Nada','Toda requisição da v1 falha','Só escritas falham'],1,'v1 lê e grava nome.',
  {titulo:'Contract cedo',situacao:'Fase 3, 50% v1.',skill:'rollout',setup:{fase:3,pctV2:50,leNova:true},rotulo:'contract com v1',ate:P=>(P.c.erro||0)>=3,tempo:10,resultado:P=>`${P.c.erro||0} erro(s) de schema.`,
   erros:['Rodar contract no mesmo release do expand.']}),
 Q('Dual write com 20% de falha na publicação. A busca…',['Fica igual ao banco','Perde eventos para sempre','Duplica eventos'],1,'Commit feito, publish perdido: nada reprocessa.',
  {titulo:'Dual write',situacao:'CDC desligado, app publica direto, 20% de falha.',skill:'cdc',setup:{cdc:false,dualWrite:true,falhaPub:20},rotulo:'dual write',ate:P=>(P.c.div||0)>=2,tempo:12,resultado:P=>`${P.s.perdidos} evento(s) perdido(s); ${P.s.evOk} entregues.`,
   erros:['Colocar o publish dentro do @Transactional achando que vira atômico.']}),
 Q('Contract aplicado; CDC publica o evento sem o campo nome; consumidor exige nome. O que acontece?',['Nada','Consumidor quebra a cada evento','Debezium bloqueia o DROP'],1,'Mudança de schema da tabela é mudança do evento do CDC.',
  {titulo:'Consumidor rígido',situacao:'Fase 3, CDC, consumidor não tolerante.',skill:'schema',setup:{fase:3,pctV2:100,leNova:true,tolerante:false},rotulo:'consumidor rígido',ate:P=>(P.c.div||0)>=2,tempo:10,resultado:P=>`${P.s.consErr} evento(s) quebraram o consumidor.`,
   erros:['Esquecer que outros times consomem a tabela via CDC.']})],

skills:[
 {id:'expand',nome:'Expand-contract na ordem certa',curto:'Expand',
  main:Q('Qual é a primeira coisa a ir para produção ao renomear uma coluna sem parada?',['O código novo','A coluna nova (expand)','O DROP'],1,'Schema compatível primeiro, código depois.',
   {setup:{fase:1,pctV2:50},rotulo:'expand',ate:P=>P.s.n>=12,tempo:8,resultado:P=>`${P.c.erro||0} erro(s).`}),
  nar:Q('Por que não usar RENAME COLUMN?',['É lento','A versão antiga do app, ainda no ar, procura o nome antigo','Não existe no PostgreSQL'],1,'Rolling deploy = duas versões juntas.'),
  devil:Q('Expand-contract são 3 deploys para trocar um nome. Vale sempre?',['Sempre','Não: com janela de manutenção ou ferramenta interna, migration simples pode ser a escolha certa','Nunca'],1,'Custo × requisito de disponibilidade.'),
  explica:'<b>Expand</b> (adiciona compatível) → <b>migrar</b> (v2 grava nas duas, backfill, flag de leitura, 100% v2) → <b>contract</b> (remove). Cada passo é compatível com a versão anterior e com a seguinte; o contract é o único sem volta.',
  reteste:Q('Em que momento o rollback da v2 para a v1 deixa de ser seguro?',['Depois do expand','Depois do contract','Nunca'],1,'Até lá, a coluna antiga está completa.'),
  tarefa:{texto:'Reinicie na <b>fase 0 com 0% de v2</b> e chegue ao <b>contract</b> passando pelas fases <b>0 → 1 → 2 → 3</b>, com <b>100% na v2 lendo a coluna nova</b>, sem <b>nenhum erro, NULL ou perda</b> (pelo menos 8 leituras da coluna nova).',setup:{fase:0,pctV2:50,leNova:false},
   check:P=>ordemOk(P)&&P.cfg.fase===3&&P.cfg.pctV2===100&&P.cfg.leNova&&P.s.novas>=8&&!(P.c.erro)&&!(P.c.nulo)&&!(P.c.perda),
   dica:'Use “Reiniciar palco” com schema na fase 0 e tráfego em 0%. Só leia a coluna nova quando nada nela estiver vazio.',ok:'Cada fase foi compatível com as versões no ar; o DROP veio por último.'}},
 {id:'backfill',nome:'Backfill e réplicas',curto:'Backfill',
  main:Q('Lote de 50 mil linhas por UPDATE. O que sofre primeiro?',['A CPU do app','O lag da réplica e os locks','O Kafka'],1,'WAL e transação grandes.',
   {setup:{fase:2,pctV2:100,lote:50,lerReplica:true},rotulo:'lote grande',ate:P=>(P.c.stale||0)>=2,tempo:10,resultado:P=>`lag ${lag(P).toFixed(1)} s; ${P.c.stale||0} leitura(s) velha(s).`}),
  nar:Q('Como tornar o backfill retomável?',['Rodar de uma vez','Filtrar por “ainda não migrado” (WHERE nome_completo IS NULL) em lotes','Guardar o offset na memória'],1,'Idempotente e retomável.'),
  devil:Q('Lote de 1 linha zera o lag. Melhor então?',['Sim','Não: o backfill leva uma eternidade e o overhead por comando domina; meça e escolha o lote que mantém o lag dentro do limite','Sim, com pool grande'],1,'Trade-off duração × impacto.'),
  explica:'Backfill em <b>lotes pequenos</b>, <b>idempotente</b> (WHERE IS NULL), com <b>pausa</b> e <b>parada por lag</b>. Leituras que exigem read-your-writes vão ao primário. Lote maior termina antes e atrasa a réplica; lote menor é o inverso.',
  reteste:Q('Lag da réplica 3 s e a regra exige que o usuário veja o que acabou de gravar. Opções?',['Nenhuma','Ler do primário após escrita ou esperar o LSN','Aumentar o lote'],1,'Read-your-writes.'),
  tarefa:{texto:'Mantendo a <b>leitura na réplica</b>, conclua o <b>backfill (100%)</b> sem <b>nenhuma leitura velha</b>.',setup:{fase:2,pctV2:100,leNova:false,lote:50,lerReplica:true},
   restricao:c=>c.lerReplica,check:P=>P.s.bf>=1&&!(P.c.stale),
   dica:'O lag depende do tamanho do lote. Ajuste e use “Reiniciar palco” (o backfill recomeça).',ok:'Lotes menores: backfill mais lento, réplica dentro do limite.'}},
 {id:'rollout',nome:'Contract só com 100% na versão nova',curto:'Rollout',
  main:Q('Contract com metade na v1. Quem falha?',['v2','v1','Ninguém'],1,'v1 depende da coluna removida.',
   {setup:{fase:3,pctV2:50,leNova:true},rotulo:'contract cedo',ate:P=>(P.c.erro||0)>=3,tempo:10,resultado:P=>`${P.c.erro||0} erro(s).`}),
  nar:Q('Antes do DROP, o que precisa ser verdade?',['Backfill a 50%','100% do tráfego numa versão que não usa a coluna antiga, há tempo suficiente para não precisar voltar','Réplica desligada'],1,'Inclua jobs, relatórios e consumidores.'),
  devil:Q('O app não usa mais a coluna. Posso dropar no mesmo dia?',['Sim','Verifique outros leitores (relatórios, ETL, CDC, outros serviços) e espere um ciclo estável','Sim, se tiver backup'],1,'O banco é compartilhado mais do que parece.'),
  explica:'O <b>contract</b> é o único passo sem volta. Só depois de 100% na versão nova, um período estável e a verificação de todos os leitores da coluna (inclusive CDC e relatórios).',
  reteste:Q('Quem mais pode ler a coluna além do app?',['Ninguém','Relatórios, ETL, consumidores de CDC, outros serviços','Só o DBA'],1,'Inventarie antes do DROP.'),
  tarefa:{texto:'Com o <b>contract já aplicado</b>, faça as <b>20 últimas requisições</b> terminarem sem erro, com pelo menos <b>8 leituras da coluna nova</b>.',setup:{fase:3,pctV2:50,leNova:true},
   restricao:c=>c.fase===3,check:P=>{const w=P.w.req||[];return w.length>=20&&!w.includes('fail')&&P.s.novas>=8},
   dica:'O schema não volta. Quem ainda está procurando a coluna antiga?',ok:'Só a versão compatível com o schema atende o tráfego.'}},
 {id:'cdc',nome:'CDC × dual write',curto:'CDC',
  main:Q('Dual write: commit no banco, publish no Kafka falha. O que acontece com a busca?',['Recebe depois','Nunca recebe','Recebe duplicado'],1,'Nada reprocessa o que não foi publicado.',
   {setup:{cdc:false,dualWrite:true,falhaPub:20},rotulo:'dual write',ate:P=>(P.c.div||0)>=2,tempo:12,resultado:P=>`${P.s.perdidos} perdidos.`}),
  nar:Q('Por que o CDC não perde o evento de um commit?',['Usa retry','Lê o log do banco: se commitou, está no WAL','Usa 2PC'],1,'O log é a fonte.'),
  devil:Q('Ligar CDC e manter o dual write “por segurança”?',['Boa ideia','Gera eventos duplicados de duas fontes; escolha uma','Indiferente'],1,'Duas fontes, duas verdades.'),
  explica:'<b>Dual write</b> são duas escritas sem transação comum: perde ou inventa eventos. <b>CDC</b> deriva eventos do log do banco (só commits, em ordem). Quando o evento precisa de contrato de negócio, use <b>Outbox</b> (lab 25), que pode ser publicado pelo próprio CDC.',
  reteste:Q('Publish dentro do @Transactional resolve o dual write?',['Sim','Não: Kafka não participa da transação do banco; o publish pode sair e o commit falhar','Sim, com acks=all'],1,'Evento fantasma.'),
  tarefa:{texto:'Com <b>20% de falha</b> na publicação direta, entregue <b>10 eventos</b> à busca sem <b>nenhuma divergência</b>.',setup:{cdc:false,dualWrite:true,falhaPub:20,fase:1,pctV2:100},
   restricao:c=>c.falhaPub>=20,check:P=>P.s.evOk>=10&&!(P.c.div),
   dica:'Quem deve ser a fonte única dos eventos? Reinicie o palco depois.',ok:'Eventos derivados do log: nenhum commit sem evento, nenhum evento duplicado.'}},
 {id:'schema',nome:'Evolução de schema e consumidores',curto:'Schema',
  main:Q('Com CDC, o DROP de uma coluna muda…',['Nada','O formato do evento publicado','Só o banco'],1,'O evento espelha a tabela.',
   {setup:{fase:3,pctV2:100,leNova:true,tolerante:false},rotulo:'consumidor rígido',ate:P=>(P.c.div||0)>=2,tempo:10,resultado:P=>`${P.s.consErr} quebras no consumidor.`}),
  nar:Q('Qual mudança de evento costuma ser compatível?',['Remover campo','Adicionar campo opcional','Renomear campo'],1,'Consumidores tolerantes ignoram o desconhecido.'),
  devil:Q('Consumidor tolerante resolve tudo?',['Sim','Não: tolerar ausência é uma coisa; usar um valor que sumiu é outra. Contrato estável (outbox) e Schema Registry com regras de compatibilidade evitam surpresas','Sim, com JSON'],1,'Tolerância é necessária, não suficiente.'),
  explica:'Com CDC, schema da tabela = schema do evento. Consumidores devem <b>tolerar campos ausentes/novos</b>; mudanças incompatíveis exigem coordenação (expand-contract também no evento). Para eventos entre times, prefira <b>outbox</b> com contrato próprio; regras de compatibilidade no Schema Registry ficam no lab 24.',
  reteste:Q('Outro time lê o tópico do CDC da sua tabela. Antes do contract você deve…',['Nada','Avisar, verificar compatibilidade e dar prazo para migrarem','Apagar o tópico'],1,'Consumidor também tem rollout.'),
  tarefa:{texto:'Com o <b>contract aplicado</b> e o CDC ligado, entregue <b>8 eventos</b> à busca sem <b>nenhuma divergência</b>.',setup:{fase:3,pctV2:100,leNova:true,cdc:true,dualWrite:false,tolerante:false},
   restricao:c=>c.fase===3&&c.cdc&&!c.dualWrite,check:P=>P.s.evOk>=8&&!(P.c.div),
   dica:'O evento mudou. Quem precisa mudar junto? Reinicie o palco depois.',ok:'Consumidor tolerante: a evolução do schema não quebrou a propagação.'}}],

diagnostico:[
 Q('Para renomear uma coluna sem parada, o primeiro passo em produção é…',['RENAME COLUMN','Adicionar a coluna nova (expand)','Deploy do código novo','DROP da antiga','Não sei'],1,'',{skill:'expand'}),
 Q('Backfill de milhões de linhas deve ser…',['Um UPDATE único','Em lotes pequenos, idempotente e com pausa','Dentro da migration Flyway, numa transação','Feito pelo app em cada leitura','Não sei'],1,'',{skill:'backfill'}),
 Q('DROP da coluna antiga deve acontecer…',['Junto do expand','Depois de 100% na versão nova e verificação dos leitores','Antes do backfill','Nunca','Não sei'],1,'',{skill:'rollout'}),
 Q('Gravar no banco e publicar no Kafka no mesmo método, sem outbox, é chamado de…',['CDC','Dual write','Saga','2PC','Não sei'],1,'',{skill:'cdc'}),
 Q('Com Debezium, remover uma coluna da tabela…',['Não afeta consumidores','Muda o evento e pode quebrar consumidores','É bloqueado pelo conector','Apaga o tópico','Não sei'],1,'',{skill:'schema'})],

final:{pergunta:Q('Tudo errado ao mesmo tempo: v2 antes da migration, dual write, lote gigante, consumidor rígido. O que vem primeiro?',['Contract','Expand (e voltar o tráfego para a v1 até lá)','Aumentar o lote','Desligar a réplica'],1,'Sem a coluna, nada funciona; e enquanto não existir, a v2 não pode atender.',
  {setup:{fase:0,pctV2:50,leNova:false,dualWrite:true,cdc:false,falhaPub:20,lote:50,lerReplica:true,tolerante:false},rotulo:'migração em pane',tempo:4}),
 tarefa:{texto:'Mantendo <b>leitura na réplica</b> e <b>20% de falha</b> na publicação direta: reinicie na <b>fase 0 com 0% de v2</b> e chegue ao <b>contract</b> (0 → 1 → 2 → 3) com <b>100% na v2 lendo a coluna nova</b>, <b>10 eventos</b> entregues e <b>todos os contadores vermelhos e de NULL em zero</b>.',
  setup:{fase:0,pctV2:50,leNova:false,dualWrite:true,cdc:false,falhaPub:20,lote:50,lerReplica:true,tolerante:false},
  restricao:c=>c.lerReplica&&c.falhaPub>=20,
  check:P=>ordemOk(P)&&P.cfg.fase===3&&P.cfg.pctV2===100&&P.cfg.leNova&&P.s.novas>=8&&P.s.evOk>=10&&!(P.c.erro)&&!(P.c.nulo)&&!(P.c.perda)&&!(P.c.stale)&&!(P.c.div),
  dica:'Antes de reiniciar: fonte única de eventos, lote que respeita a réplica e consumidor preparado para o contract. Depois, fase a fase.',ok:'Schema, dados, réplica e consumidores evoluíram juntos sem nenhuma requisição ou evento perdido.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Exemplos fictícios para treino.',itens:[
  {nome:'1. Coluna NOT NULL nova (simples)',passos:[{fase:'Erro comum',d:'ADD COLUMN ... NOT NULL sem default em tabela com dados: falha.'},{fase:'Correção',d:'ADD nullable → backfill → ADD CONSTRAINT ... CHECK (col IS NOT NULL) NOT VALID → VALIDATE CONSTRAINT → SET NOT NULL.'}],fim:'Sem lock longo.',risco:'SET NOT NULL direto varrendo a tabela sob ACCESS EXCLUSIVE.'},
  {nome:'2. Split de endereço (profissional)',passos:[{fase:'Contexto',d:'endereco (texto) vira logradouro, numero, cep.'},{fase:'Decisão',d:'Expand com 3 colunas; v2 grava as duas formas; parser no backfill com relatório de linhas não parseáveis.'},{fase:'Trade-off',d:'Linhas ambíguas ficam para revisão manual antes do contract.'}],fim:'Contract após 2 semanas.',risco:'Parser diferente no app e no backfill.'},
  {nome:'3. Busca alimentada por CDC (complexo)',passos:[{fase:'Contexto',d:'Índice de busca alimentado por Debezium; dois times consomem o tópico.'},{fase:'Problema',d:'Contract removeria campo usado por um consumidor.'},{fase:'Decisão',d:'Expand também no evento (campo novo), comunicação com prazo, depois contract; migração para outbox com contrato próprio no próximo trimestre.'},{fase:'Operação',d:'Alerta de WAL retido no slot acima de 10 GB (hipótese).'}],fim:'Nenhum consumidor quebrou.',risco:'Slot órfão após desligar um ambiente de teste.'}]}]},
 {tipo:'tabela',titulo:'Fontes (consultadas em 06/12/2026)',head:['Fonte','O que sustenta'],rows:[
  [lnk('PostgreSQL — ALTER TABLE','https://www.postgresql.org/docs/current/sql-altertable.html'),'Locks, ADD COLUMN, NOT VALID/VALIDATE, SET NOT NULL.'],
  [lnk('Flyway — documentação','https://documentation.red-gate.com/flyway'),'Migrations versionadas e histórico. Flyway CLI 13.13.0 saiu em 19/11/2026.'],
  [lnk('Flyway — Script config files','https://documentation.red-gate.com/fd/script-config-files-224003083.html'),'Arquivo .conf por migration com executeInTransaction.'],
  [lnk('Flyway — PostgreSQL transactional lock','https://documentation.red-gate.com/fd/reference/configuration/flyway-namespace/flyway-postgresql-namespace/flyway-postgresql-transactional-lock-setting'),'Padrão true; usar false com CREATE INDEX CONCURRENTLY.'],
  [lnk('Debezium — PostgreSQL connector','https://debezium.io/documentation/reference/stable/connectors/postgresql.html'),'pgoutput, replication slot, snapshot, column.exclude.list. Linha 3.x em 2026 (3.6 estável em meados de 2026; 3.7 em beta em ago/2026 — confira a versão atual).'],
  [lnk('Martin Fowler — Parallel Change','https://martinfowler.com/bliki/ParallelChange.html'),'Expand-contract.'],
  [lnk('PostgreSQL — Monitoring replication','https://www.postgresql.org/docs/current/monitoring-stats.html#MONITORING-PG-STAT-REPLICATION-VIEW'),'replay_lag em pg_stat_replication.']],nota:'Lag de réplica e tamanhos são de um modelo hipotético. Versão exata do Debezium não verificada além da busca de dez/2026.'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> JPA e transações (lab 5), Performance de banco (lab 18: CREATE INDEX CONCURRENTLY, locks).','<b>Este lab:</b> expand → backfill → flag → rollout → contract; réplica e lag; CDC × dual write × outbox; evolução do evento.','<b>Depois:</b> Sistemas distribuídos (lab 22, replicação), Mensageria confiável (lab 24, Schema Registry), Sagas e Outbox (lab 25), CI/CD (lab 31, rollout), SRE e DR (lab 29, réplica não é backup).']}]
};
})();
