/* Tema: Data architecture e database scaling (trilha System Design Engineering, parte 1). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const CAP=10; // mil ops/s por shard primário (hipótese didática)
const REPCAP=10; // mil leituras/s por réplica (hipótese)
const CHAVES=['data de criação','user_id (hash)','agência'];

/* ---------- modelo (hipotético, determinístico) ----------
 Carga C (mil ops/s): 15% escrita, 80% leitura, 5% busca textual.
 Redis absorve 60% das leituras (perfil, limites, catálogo). Com réplicas, só a leitura de saldo pós-escrita (35%) precisa da primária.
 Comprovante como BLOB dobra o custo da escrita. Busca sem search engine faz scatter-gather em todos os shards (custo 3×). */
function fracMod(a,b){let m=0;for(let k=0;k<10000;k++)if(k%a!==k%b)m++;return m/10000}
function modelo(c,n){
 const W=.15*c.carga,R=.8*c.carga,S=.05*c.carga;
 const sh=c.chave===1?1/n:c.chave===2?Math.max(1/n,Math.min(1,.4)):1;
 const sr=c.chave===1?1/n:c.chave===2?sh:(n>1?.6:1);
 const wc=c.obj?1:2;
 const Rc=R*(c.redis?.4:1);
 const Rp=c.replicas>0?(c.saldoReplica?0:.35*Rc):Rc;
 const Rrep=Rc-Rp;
 const scan=c.busca?0:S*3;
 const hot=W*sh*wc+Rp*sr+scan;
 const coldW=n>1?W*(1-sh)*wc/(n-1):0,coldR=n>1?Rp*(1-sr)/(n-1):0;
 const cold=n>1?coldW+coldR+scan:hot;
 const rHot=hot/CAP,rCold=cold/CAP,rRep=c.replicas>0?(Rrep*sr)/(c.replicas*REPCAP):0;
 const rMax=Math.max(rHot,rRep),err=rMax>1?1-1/rMax:0;
 const velho=c.replicas>0&&c.saldoReplica;
 return {W,R,S,hot,rHot,rCold,rRep,rMax,err,velho,sh};
}
function calc(P){const c=P.cfg,s=P.s;
 if(c.shards!==s.n){const mv=c.consistente?Math.abs(c.shards-s.n)/Math.max(c.shards,s.n):fracMod(s.n,c.shards);
  s.moved=mv;s.movedTotal+=mv;s.reshards++;P.log('resharding',{de:s.n,para:c.shards,movidas:+mv.toFixed(3),modo:c.consistente?'consistent':'mod N'});s.n=c.shards;
  P.flash('rt',mv>.5?'alert':'mid')}
 s.m=modelo(c,s.n);P.count('calc')}
function segundo(P){const m=P.s.m;if(!m)return;
 const k=m.err>0?'fail':(m.rMax>.8||m.velho)?'mid':'ok';
 if(m.velho)P.count('velho');if(m.err>0)P.count('segErro');P.win('seg',k)}
function token(P){const c=P.cfg,s=P.s,m=s.m;if(!m)return;s.k++;const i=s.k%20;
 const tipo=m.err>0&&s.k%3===0?'fail':m.rMax>.8?'mid':'ok';
 if(i<3){P.path(['app','rt','s1'],c.chave===1?'ok':tipo);if(i===0)P.send('app','obj',c.obj?'ok':'blocked');return}
 if(i===19){if(c.busca){P.send('app','busca','ok')}else{P.path(['app','rt'],'mid',()=>{['s1','s2','s3'].forEach(x=>P.send('rt',x,m.rHot>1?'fail':'mid'))})}return}
 if(c.redis&&i%5<3){P.send('app','redis','ok');return}
 const alvo=['s1','s2','s3'][s.k%3];
 if(c.replicas>0&&(c.saldoReplica||i%3)){P.path(['app','rt',alvo],'ok',()=>P.send(alvo,'rep',c.saldoReplica&&i%3===0?'fail':'ok'));return}
 P.path(['app','rt',alvo],tipo)}

const palco={
 nodes:[
  {id:'redis',label:'Redis',x:.36,y:.16},{id:'s1',label:'Shard A',x:.62,y:.16},
  {id:'app',label:'App',x:.1,y:.5},{id:'rt',label:'Roteador',x:.36,y:.5},{id:'s2',label:'Shard B',x:.62,y:.5},{id:'rep',label:'Réplicas',x:.88,y:.5},
  {id:'obj',label:'Objetos',x:.1,y:.84},{id:'busca',label:'Busca',x:.36,y:.84},{id:'s3',label:'Shard C',x:.62,y:.84}],
 edges:[{from:'app',to:'rt'},{from:'app',to:'redis',show:c=>c.redis},{from:'app',to:'busca',show:c=>c.busca},{from:'app',to:'obj',show:c=>c.obj},
  {from:'rt',to:'s1'},{from:'rt',to:'s2'},{from:'rt',to:'s3'},
  {from:'s1',to:'rep',show:c=>c.replicas>0},{from:'s2',to:'rep',show:c=>c.replicas>0},{from:'s3',to:'rep',show:c=>c.replicas>0},
  {from:'s3',to:'busca',dash:true,show:c=>c.busca}],
 defaults:{carga:60,shards:4,chave:1,consistente:true,replicas:2,saldoReplica:false,redis:true,busca:true,obj:true},
 controls:[
  {type:'range',key:'carga',label:'Carga (mil ops/s)',min:20,max:300,step:20,fmt:v=>v+' mil/s'},
  {type:'range',key:'shards',label:'Shards',min:1,max:16},
  {type:'range',key:'chave',label:'Partition key',min:0,max:2,fmt:v=>CHAVES[v]},
  {type:'toggle',key:'consistente',label:'Distribuição',onTxt:'consistent hashing',offTxt:'hash mod N'},
  {type:'range',key:'replicas',label:'Réplicas de leitura por shard',min:0,max:3},
  {type:'toggle',key:'saldoReplica',label:'Saldo pós-transferência lido da',onTxt:'réplica',offTxt:'primária'},
  {type:'toggle',key:'redis',label:'Redis para perfil/limites (cache)'},
  {type:'toggle',key:'busca',label:'Busca no extrato',onTxt:'search engine (CDC)',offTxt:'LIKE em todos os shards'},
  {type:'toggle',key:'obj',label:'Comprovantes (PDF)',onTxt:'object storage',offTxt:'BLOB no banco'}],
 presets:[
  {label:'Partition key = data',cfg:{chave:0,shards:8,carga:100}},
  {label:'Resharding com hash mod N',cfg:{consistente:false,shards:8,carga:100}},
  {label:'Saldo lido da réplica',cfg:{saldoReplica:true,carga:160,shards:8}},
  {label:'Busca com LIKE',cfg:{busca:false,carga:100,shards:8}},
  {label:'Tudo no banco relacional',cfg:{obj:false,redis:false,carga:160,shards:8}}],
 counters:[
  {key:'hotC',label:'Shard mais quente',get:P=>P.s.m?Math.round(P.s.m.rHot*100)+'%':'—',dep:['calc'],tone:'mid'},
  {key:'repC',label:'Réplicas',get:P=>P.cfg.replicas?Math.round(P.s.m.rRep*100)+'%':'—',dep:['calc']},
  {key:'e',label:'Throttling agora',get:P=>P.s.m?(P.s.m.err*100).toFixed(0)+'%':'—',dep:['calc'],tone:'fail'},
  {key:'velho',label:'Seg. com saldo velho',tone:'fail'},
  {key:'mov',label:'Chaves movidas',get:P=>P.s.reshards?Math.round(P.s.moved*100)+'% · total '+Math.round(P.s.movedTotal*100)+'%':'—',dep:['calc']},
  {key:'stor',label:'No banco/ano',get:P=>P.cfg.obj?'180 TB':'3,8 PB',dep:['calc']}],
 windows:[{key:'seg',label:'Saúde por segundo',size:10}],
 legend:[['ok','dentro da capacidade e consistente'],['mid','> 80% ou leitura velha'],['fail','throttling (acima da capacidade)'],['mute','não grava no banco']],
 configNome:'data plan (simulação)',
 init(P){const c=P.cfg;return {n:c.shards,k:0,moved:0,movedTotal:0,reshards:0,m:modelo(c,c.shards)}},
 tick(P){P.every('calc',.5,()=>calc(P));P.every('seg',1,()=>segundo(P));P.every('tk',.3,()=>token(P))},
 paint(P){const c=P.cfg,s=P.s,m=s.m;if(!m)return;const st=r=>r>1?'alert':r>.8?'mid':'on';
  P.node('app',{st:'idle',sub:c.carga+' mil ops/s'});
  P.node('rt',{st:'on',sub:(c.consistente?'anel · ':'mod ')+s.n});
  P.node('s1',{st:st(m.rHot),sub:'quente '+Math.round(m.rHot*100)+'%'});
  P.node('s2',{st:'on',sub:s.n+' shard(s)'});
  P.node('s3',{st:st(m.rCold),sub:'frio '+Math.round(m.rCold*100)+'%'});
  P.node('rep',{st:c.replicas?(m.velho?'mid':st(m.rRep)):'off',sub:c.replicas?c.replicas+'×/shard':'nenhuma'});
  P.node('redis',{st:c.redis?'on':'off',sub:c.redis?'60% das leituras':'desligado'});
  P.node('busca',{st:c.busca?'on':'off',sub:c.busca?'índice via CDC':'scatter LIKE'});
  P.node('obj',{st:c.obj?'on':'off',sub:c.obj?'PDFs':'BLOB no banco'})},
 configText(c){const m=modelo(c,c.shards);return ['# data plan (premissas hipotéticas)',
  'carga: '+c.carga+' mil ops/s   # 15% escrita, 80% leitura, 5% busca',
  'postgres_shards: '+c.shards+'   # capacidade '+CAP+' mil ops/s cada',
  'partition_key: '+CHAVES[c.chave],
  'roteamento: '+(c.consistente?'consistent_hashing  # anel com vnodes':'hash(key) % '+c.shards),
  'replicas_leitura_por_shard: '+c.replicas,
  'leitura_saldo_pos_escrita: '+(c.saldoReplica?'replica':'primaria'),
  'redis_cache: '+(c.redis?'perfil, limites (TTL curto)':'nenhum'),
  'busca_extrato: '+(c.busca?'opensearch via CDC   # eventual':'LIKE em todos os shards'),
  'comprovantes: '+(c.obj?'object storage (chave no banco)':'BLOB no banco'),
  '# conta (shard mais quente):',
  '#   escrita '+m.W.toFixed(0)+' × '+m.sh.toFixed(2)+(c.obj?'':' × 2')+' + leituras + busca = '+m.hot.toFixed(1)+' mil/s',
  '#   utilização = '+m.hot.toFixed(1)+' ÷ '+CAP+' = '+Math.round(m.rHot*100)+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,m=s.m;if(!m)return '';const t=[];
  t.push(`${s.n} shard(s). O mais quente está a <b>${Math.round(m.rHot*100)}%</b> e o mais frio a ${Math.round(m.rCold*100)}%.`);
  if(c.chave===0&&s.n>1)t.push('Chave por data: toda escrita nova cai no shard mais recente (hot partition).');
  if(c.chave===2&&s.n>2)t.push('Chave por agência: uma agência grande concentra 40% da carga.');
  if(!c.busca)t.push('Busca textual varre todos os shards (scatter-gather): adicionar shards não reduz esse custo por shard.');
  if(!c.obj)t.push('PDFs no banco dobram o custo de escrita e fazem o volume anual saltar de ~180 TB para ~3,8 PB.');
  if(m.velho)t.push('Saldo pós-transferência lido da réplica: o cliente pode ver o saldo antigo.');
  if(s.reshards)t.push(`Último resharding moveu <b>${Math.round(s.moved*100)}%</b> das chaves (total acumulado ${Math.round(s.movedTotal*100)}%).`);
  if(m.err>0)t.push(`<b>${(m.err*100).toFixed(0)}%</b> das operações sofrem throttling.`);
  return t.join(' ')}
};

const fl=rows=>rows.map(r=>({t:r[0],d:r[1],foco:r[2],caminho:r[3],tipo:r[4],code:r[5]}));

window.TEMA={
id:'sd-dados',titulo:'Data architecture e database scaling',curto:'SD: dados',alvo:4,
premissa:'Nível assumido: dev backend com SQL e JPA no dia a dia. Domínio: Banco Aurora (fictício) com 500 milhões de usuários (escala hipotética, maior que a de qualquer banco brasileiro). Capacidades por shard, volumes e hit rates são premissas didáticas; limites de produtos citados têm fonte e data.',
palco,
inicio:{titulo:'Dados não escalam por mágica: escalam por chave, cópia e especialização',
 lead:'Uma aplicação stateless escala adicionando instâncias. Dados não: alguém precisa decidir onde cada registro mora, quantas cópias existem, quem lê a cópia velha e qual banco serve cada padrão de acesso. Neste lab você desenha o armazenamento de 500 milhões de usuários.',
 pontos:[['Modelo certo para o acesso','Relacional (transações, joins), documento (agregados flexíveis), chave-valor (acesso por chave, baixa latência), wide-column (escrita massiva por partição), grafo (relações), search engine (texto), object storage (arquivos).'],
  ['Particionar','Sharding divide os dados por uma chave. A chave decide se a carga se espalha ou se concentra (hot partition).'],
  ['Replicar','Réplicas de leitura multiplicam leitura, não escrita, e chegam atrasadas.'],
  ['Persistência poliglota','Cada padrão de acesso no armazenamento adequado, com um dono da verdade e as outras cópias derivadas.'],
  ['Prova deste lab','Armazenamento para 500 milhões de usuários: chave de partição, resharding, réplicas, cache, busca e arquivos, com contas.']]},
labIntro:'Tokens são escritas (App → Shard A), leituras (Redis, shards ou réplicas), buscas (Busca ou varredura) e comprovantes (Objetos). A utilização vem de um modelo com conta visível no trecho de configuração.',

context:[
 {titulo:'Um banco, um shard',cfg:{shards:1,carga:40,replicas:0,redis:false},
  texto:'Tudo num PostgreSQL: 40 mil ops/s para 10 mil de capacidade (premissa). Escala vertical ajuda até o teto da máquina; a partir daí, é preciso dividir.',olhe:'o shard quente acima de 100% e os segundos vermelhos.',foco:['s1']},
 {titulo:'Particionar pela data',cfg:{shards:8,chave:0,carga:100},
  texto:'Oito shards, chave = data de criação. Parece natural, mas toda escrita nova cai no shard de hoje. Sete shards dormem, um pega fogo.',olhe:'Shard A quente e Shard C frio.',foco:['s1','s3']},
 {titulo:'Chave = user_id com hash',cfg:{shards:8,chave:1,carga:100},
  texto:'Hash do user_id espalha usuários uniformemente. As consultas do usuário ficam num shard só. Consultas “todas as transações do dia” agora varrem todos.',olhe:'quente e frio parecidos.',foco:['rt','s2']},
 {titulo:'Crescer: mod N × consistent hashing',cfg:{shards:8,consistente:false,carga:100},
  texto:'Com hash mod N, ir de 8 para 9 shards muda o destino de quase todas as chaves: migração gigante. Com consistent hashing, só ~1/N se move. Experimente mexer no número de shards.',olhe:'o contador “Chaves movidas” ao mudar os shards.',foco:['rt']},
 {titulo:'Réplicas e o saldo velho',cfg:{shards:8,carga:160,saldoReplica:true},
  texto:'Réplicas aliviam leitura, mas recebem as escritas com atraso. Ler o saldo logo após transferir na réplica mostra o valor antigo.',olhe:'“Seg. com saldo velho” subindo.',foco:['rep']},
 {titulo:'Cada acesso no lugar certo',cfg:{shards:8,carga:200,replicas:2},
  texto:'Redis para perfil/limites, search engine alimentado por CDC para busca no extrato, object storage para PDFs. O relacional continua dono da verdade do dinheiro.',olhe:'a janela verde com 200 mil ops/s.',foco:['redis','busca','obj']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['SQL (relacional)','<p>Tabelas, schema, transações ACID, joins, constraints. Forte para dinheiro, ledger e invariantes entre registros. Escala de escrita vertical ou com particionamento (nativo por tabela, ou extensões/serviços distribuídos).</p>'],
  ['Documento','<p>Agregado como documento (JSON/BSON). Bom quando o acesso é pelo agregado inteiro e o schema varia. Ex.: MongoDB (sharding por shard key).</p>'],
  ['Chave-valor','<p>get/put por chave, latência baixa. Redis (em memória, estruturas de dados, cache, rate limit), DynamoDB (gerenciado, partição por chave).</p>'],
  ['Wide-column','<p>Partições com linhas ordenadas por clustering key; escrita massiva e consulta por partição. Ex.: Cassandra. Modela-se pela consulta, não pela entidade.</p>'],
  ['Grafo','<p>Nós e arestas com travessias eficientes (ex.: rede de contas para detectar fraude em anel).</p>'],
  ['Search engine','<p>Índice invertido para texto, relevância e filtros facetados (OpenSearch/Elasticsearch). Normalmente cópia derivada, alimentada por CDC ou eventos; não é fonte da verdade.</p>'],
  ['Object storage','<p>Arquivos imutáveis por chave (S3 e equivalentes): barato, durável, sem consulta. O banco guarda a referência.</p>'],
  ['Particionamento × sharding × federação','<p><b>Particionamento</b>: dividir uma tabela (pode ser no mesmo servidor). <b>Sharding</b>: partições em servidores diferentes. <b>Federação</b>: bancos separados por função/domínio (cadastro, ledger, extrato).</p>'],
  ['Consistent hashing','<p>Chaves e nós num anel; cada chave vai ao próximo nó. Adicionar um nó move só as chaves do trecho dele (~1/N). Nós virtuais equilibram a distribuição.</p>'],
  ['Hot partition','<p>Uma partição recebe carga desproporcional (chave por data, cliente gigante, item viral). Mitigações: chave com mais cardinalidade, sufixo aleatório (write sharding), cache, isolar a chave quente.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['PostgreSQL (relacional)','Dinheiro, ledger, invariantes, transações entre registros, consultas ad hoc','Escrita acima do que um nó aguenta sem plano de particionamento','Correção e flexibilidade de consulta; escala de escrita exige sharding ou extensão distribuída'],
   ['MongoDB (documento)','Agregados autocontidos, schema variável, acesso pelo agregado','Invariantes entre muitos documentos, relatórios com joins pesados','Flexibilidade e sharding nativo; modelagem por acesso e transações multi-documento com custo'],
   ['Redis (chave-valor em memória)','Cache, sessão, contadores, rate limit, leaderboard','Fonte única da verdade de dado financeiro sem persistência adequada','Latência sub-ms; memória cara, persistência e failover a configurar'],
   ['DynamoDB (chave-valor gerenciado)','Acesso previsível por chave em escala, operação mínima','Consultas ad hoc, joins, padrões de acesso desconhecidos','Escala gerenciada; modelagem rígida por acesso e limites por partição'],
   ['Search engine','Busca textual, filtros e relevância','Fonte da verdade, leitura imediatamente consistente','Busca rica; cópia eventual e cluster a operar'],
   ['Object storage','Arquivos (PDF, imagens, exports)','Dados consultados por campo','Barato e durável; sem consulta, latência maior']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Hot partition','<p>Uma chave concentra escrita/leitura e sofre throttling enquanto as outras sobram. No DynamoDB, por exemplo, a documentação descreve throttling quando uma partição passa de 3.000 leituras ou 1.000 escritas por segundo, com capacidade adaptativa redistribuindo dentro desses limites (consulta em dez/2026). Detecção: métricas por partição/chave. Correção: chave de maior cardinalidade, write sharding, cache.</p>'],
   ['Resharding caro','<p>Hash mod N move quase todas as chaves ao mudar N. Mesmo com consistent hashing, mover dados exige cópia online, dupla leitura/escrita temporária e verificação. Planeje partições lógicas (ex.: 4.096) mapeadas para poucos nós físicos.</p>'],
   ['Leitura em réplica atrasada','<p>Replicação assíncrona quebra read-your-writes. Roteie leituras pós-escrita para a primária ou use token de sessão/LSN mínimo.</p>'],
   ['Cópias divergentes','<p>Persistência poliglota cria cópias (busca, cache, analytics). Sem um dono da verdade e um pipeline (CDC/outbox) confiável, elas divergem. Reconcilie e meça o atraso.</p>'],
   ['Consultas entre shards','<p>Join e agregação globais viram scatter-gather. Mantenha visões derivadas (analytics, search) para isso.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Banco Aurora, 500 milhões de usuários. Classifique cada decisão.',itens:[
   ['Ledger de transferências em PostgreSQL particionado por conta','Adequada','Transação local por conta, invariantes, auditoria.'],
   ['Saldo como fonte da verdade só no Redis','Inadequada','Memória/failover não garantem durabilidade financeira; Redis como cache sim.'],
   ['Busca “pix mercado” no extrato via OpenSearch alimentado por CDC','Adequada','Índice invertido; aceita segundos de atraso.'],
   ['PDF de comprovante como BLOB na tabela de transações','Inadequada','Infla backup, replicação e custo; object storage com referência.'],
   ['Partition key = data de criação para transações','Inadequada','Hot partition no dia corrente.'],
   ['Rede de contas para fraude em banco de grafo derivado','Adequada','Travessias de vários saltos; cópia analítica, não fonte da verdade.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',titulo:'Problem Statement, Requirements e Constraints',itens:[
   ['Problem Statement','<p>Armazenar e servir dados de 500 milhões de usuários (escala hipotética): cadastro, contas, ledger de transações, extrato pesquisável e comprovantes.</p>'],
   ['Requisitos funcionais','<ul><li>Cadastro e contas.</li><li>Registrar transferências (ledger).</li><li>Saldo, extrato por período e busca textual no extrato.</li><li>Download de comprovante.</li></ul>'],
   ['Requisitos não funcionais','<ul><li>Saldo pós-transferência sempre atualizado para o próprio cliente.</li><li>Nenhuma perda de transação confirmada (RPO 0 na região primária).</li><li>Crescimento sem migração big-bang.</li><li>Busca no extrato com até alguns segundos de atraso.</li><li>Retenção de 5 anos (hipótese; confira a regulação aplicável).</li></ul>'],
   ['Restrições','<ul><li>Time sabe PostgreSQL; cloud com object storage e search gerenciado.</li><li>Shard primário: 10 mil ops/s e ~10 TB úteis (premissas de teste).</li></ul>']]},
  {tipo:'tabela',titulo:'Capacity Estimation (premissas hipotéticas, conta visível)',head:['Item','Premissa','Conta','Resultado'],rows:[
   ['Cadastro','2 KB por usuário','500 M × 2 KB','≈ 1 TB'],
   ['Transações/mês','30 por usuário','500 M × 30','15 bilhões/mês'],
   ['Escritas médias','mês ≈ 2,6 M s','15 bi ÷ 2,6 M','≈ 5,8 mil/s (pico 10× ≈ 58 mil/s)'],
   ['Ledger/ano','1 KB por transação','15 bi × 1 KB × 12','≈ 180 TB/ano'],
   ['Retenção 5 anos','—','180 TB × 5','≈ 900 TB'],
   ['Shards por volume','10 TB por shard','900 TB ÷ 10 TB','≈ 90 shards'],
   ['Shards por escrita','10 mil/s a 60%','58 mil ÷ 6 mil','≈ 10 shards'],
   ['Comprovantes','20 KB PDF por transação','15 bi × 20 KB × 12','≈ 3,6 PB/ano → object storage']],
   nota:'Insight da conta: o número de shards é ditado pelo volume retido, não pela vazão. Isso sugere particionar também por tempo dentro do shard (partições mensais) e arquivar frio em storage mais barato.'},
  {tipo:'acordeao',titulo:'Architecture, Communication e Data Strategy',itens:[
   ['Architecture','<p>Federação por domínio (cadastro, ledger, notificações). Ledger em PostgreSQL com 4.096 partições lógicas por hash(conta) mapeadas em N nós físicos; partições mensais dentro de cada shard. Réplicas de leitura por shard. Redis para perfil/limites. OpenSearch para busca. Object storage para PDFs.</p>'],
   ['Communication','<p>Escrita síncrona no shard dono da conta; CDC/outbox alimenta busca, analytics e grafo antifraude de forma assíncrona.</p>'],
   ['Data Strategy','<p>Fonte da verdade: ledger relacional. Cópias derivadas: cache (TTL + invalidação por evento), índice de busca (CDC), data lake. Transferência entre contas em shards diferentes vira processo em etapas (lab de Sagas) ou ledger com conta de trânsito.</p>']]},
  {tipo:'tabela',titulo:'Failure Analysis',head:['Falha','Efeito','Mitigação'],rows:[
   ['Primária de um shard cai','Contas daquele shard sem escrita','Failover para réplica síncrona/quorum; só 1/N dos clientes afetados'],
   ['Hot key (conta de empresa enorme)','Throttling naquela partição','Subcontas/write sharding, fila de lançamentos'],
   ['CDC atrasa','Busca desatualizada','Mostrar “atualizado há X s”, alarme de lag'],
   ['Resharding com erro','Leituras no shard errado','Partições lógicas, dupla escrita verificada, rollback por mapa'],
   ['Redis perde dados','Cache frio','Fonte da verdade intacta; aquecimento gradual']]},
  {tipo:'acordeao',titulo:'Scalability, Security, Trade-off Matrix e Decision Record',itens:[
   ['Scalability','<p>Escrita escala com shards (partições lógicas → nós); leitura com réplicas e cache; busca e arquivos em sistemas próprios. Consultas globais em visões derivadas.</p>'],
   ['Security','<p>Criptografia em repouso e em trânsito, chaves por domínio, dado pessoal minimizado nas cópias (busca não precisa de documento completo), URLs assinadas e curtas para comprovantes.</p>'],
   ['Trade-off Matrix','<table><tr><th>Decisão</th><th>Ganha</th><th>Paga</th></tr><tr><td>hash(conta)</td><td>carga uniforme</td><td>consultas globais caras</td></tr><tr><td>Consistent/partições lógicas</td><td>resharding barato</td><td>camada de roteamento</td></tr><tr><td>Réplicas</td><td>leitura</td><td>atraso; rotear pós-escrita</td></tr><tr><td>Poliglota</td><td>cada acesso eficiente</td><td>cópias, pipelines, mais sistemas</td></tr></table>'],
   ['Decision Record (ADR-005)','<p><b>Decisão:</b> ledger em PostgreSQL sharded por hash(conta) com partições lógicas; leituras pós-escrita na primária; Redis como cache; OpenSearch via CDC; PDFs em object storage. <b>Rejeitado:</b> chave por data (hot partition), DynamoDB como ledger (equipe e consultas ad hoc). <b>Revisar:</b> se o padrão de acesso se estabilizar e a operação de shards pesar.</p>']]}]},
 {tipo:'tabela',titulo:'PostgreSQL × MongoDB × Redis × DynamoDB',head:['Critério','PostgreSQL','MongoDB','Redis','DynamoDB'],rows:[
  ['Modelo','Relacional','Documento','Chave-valor/estruturas em memória','Chave-valor/documento gerenciado'],
  ['Transações','ACID completo','Multi-documento (com custo)','Limitadas (MULTI, scripts)','Transações com limites'],
  ['Escala de escrita','Vertical; sharding por extensão/aplicação','Sharding nativo por shard key','Cluster por hash slots','Partições automáticas por chave'],
  ['Consultas ad hoc','Fortes','Boas por agregado','Fracas','Fracas (pense nos acessos antes)'],
  ['Limite citado','—','—','Memória','Item até 400 KB; partição até 3.000 RCU/1.000 WCU (docs AWS, dez/2026)']],
  nota:'Nenhum é resposta universal: escolha pelo padrão de acesso, invariantes, time e operação.'}],

passosCfg:{shards:8,carga:100},
passos:[
 {titulo:'Caminho de uma escrita e de uma leitura',intro:'Roteamento por chave, réplica e cópias derivadas.',passos:fl([
  ['App → Roteador','Calcula o shard: hash(user_id) no anel ou na tabela de partições lógicas.',['rt'],['app','rt'],'ok','int particao = Math.floorMod(murmur3(contaId), 4096);\nNo no = mapa.noDaParticao(particao); // mapa versionado\nreturn no.dataSource();'],
  ['Roteador → Shard','Transação local no shard dono da conta.',['s1'],['rt','s1']],
  ['Shard → Réplicas','Replicação assíncrona (atraso de ms a s).',['rep'],['s1','rep'],'mid'],
  ['Shard → Busca (CDC)','Log de mudanças alimenta o índice de busca.',['busca'],['s3','busca'],'mid'],
  ['Leitura de perfil','Redis primeiro; miss vai ao shard.',['redis'],['app','redis']],
  ['Leitura de saldo pós-escrita','Na primária do shard, não na réplica.',['s2'],['app','rt','s2']]])},
 {titulo:'Resharding com partições lógicas',passos:fl([
  ['Partições lógicas','4.096 partições fixas; o mapa diz em que nó cada uma mora.',['rt']],
  ['Novo nó','Escolha partições para mover (~1/N).',['s2']],
  ['Cópia online','Snapshot + replicação da partição para o nó novo.',['s2','s3'],['s2','rep'],'mid'],
  ['Corte','Bloqueio curto de escrita da partição, troca no mapa (versão +1).',['rt'],null,'mid'],
  ['Verificação','Contagens/checksums; mapa antigo fica para rollback.',['rt']]])},
 {titulo:'Escolhendo a partition key',passos:[
  {t:'Alta cardinalidade',d:'Muitos valores distintos (user_id, conta_id) espalham a carga.',estado:['data, agência','conta_id']},
  {t:'Acesso local',d:'As consultas mais frequentes devem ficar num shard (extrato da conta).',estado:['scatter-gather','consulta em 1 shard']},
  {t:'Sem crescimento monotônico',d:'Chave que só cresce (data, sequência) concentra escrita no fim.',estado:['hot partition','distribuída']},
  {t:'Chave gigante',d:'Conta de empresa com milhões de lançamentos: subchave (conta#bucket) ou isolamento.',estado:['uma partição saturada','write sharding']}]}],

cenarios:[
 Q('8 shards com chave = data de criação a 100 mil ops/s. O que acontece?',['Carga uniforme','Um shard quente, os outros ociosos','Tudo cai','Nada muda'],1,
  'Toda escrita nova vai ao shard de hoje: 15 mil escritas/s em 10 mil de capacidade.',
  {titulo:'Hot partition',situacao:'Chave monotônica.',skill:'chave',setup:{chave:0,shards:8,carga:100},rotulo:'chave = data',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Quente ${Math.round(P.s.m.rHot*100)}%, frio ${Math.round(P.s.m.rCold*100)}%.`,
   erros:['Adicionar shards: o de hoje continua recebendo tudo.']}),
 Q('Hash mod N: você vai de 8 para 12 shards. Quanto dos dados muda de lugar?',['~1/12','~1/3','~2/3','Nada'],2,
  'Só ficam no lugar as chaves com k mod 8 = k mod 12 (1/3). Mexa no controle de shards para ver.',
  {titulo:'Resharding mod N',situacao:'Distribuição hash mod N.',skill:'resharding',setup:{consistente:false,shards:8,carga:100},rotulo:'8 shards, mod N',
   ate:P=>(P.c.calc||0)>=3,tempo:4,resultado:P=>`De 8 para 12: mod N move ${Math.round(fracMod(8,12)*100)}% das chaves; consistent hashing, ~${Math.round(4/12*100)}%. Mexa no controle de shards para ver no contador.`,
   erros:['Achar que hash uniforme resolve crescimento.']}),
 Q('Saldo pós-transferência lido da réplica. O cliente…',['Vê o saldo novo','Pode ver o saldo antigo','Recebe erro','Nada'],1,
  'Réplica assíncrona chega depois.',
  {titulo:'Réplica atrasada',situacao:'Leituras de saldo na réplica.',skill:'replicas',setup:{saldoReplica:true,carga:160,shards:8},rotulo:'saldo na réplica',
   ate:P=>(P.c.velho||0)>=3,tempo:6,resultado:P=>`${P.c.velho||0} segundos com leituras de saldo velhas.`,
   erros:['Ler tudo da primária: perde o ganho das réplicas.']}),
 Q('Busca “pix mercado” com LIKE em 8 shards. E se dobrar os shards?',['Melhora proporcionalmente','Cada busca continua varrendo todos os shards','Some a carga','Piora a escrita'],1,
  'Scatter-gather cresce com N; o custo por shard não cai.',
  {titulo:'Busca por LIKE',situacao:'Sem search engine.',skill:'busca',setup:{busca:false,carga:100,shards:8},rotulo:'LIKE',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Shard mais quente ${Math.round(P.s.m.rHot*100)}%.`,
   erros:['Criar índice B-tree para LIKE \'%texto%\': não ajuda com curinga à esquerda.']}),
 Q('Tudo no relacional: PDFs como BLOB e sem cache. O que pesa?',['Nada','Escrita dobrada, leituras repetidas e volume de PB no banco','Só o backup','Só a busca'],1,
  'Cada padrão de acesso no armazenamento errado custa carga e volume.',
  {titulo:'Só relacional',situacao:'BLOB no banco, sem Redis.',skill:'poliglota',setup:{obj:false,redis:false,carga:160,shards:8},rotulo:'tudo no banco',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Quente ${Math.round(P.s.m.rHot*100)}%; volume ${P.cfg.obj?'180 TB':'3,8 PB'}/ano no banco.`,
   erros:['Trocar tudo por NoSQL: o ledger precisa de transação e invariantes.']}),
 Q('Chave = agência com 8 shards. A agência maior tem 40% dos clientes. Resultado?',['Uniforme','Um shard com 40% da carga','Melhor que data','Não muda'],1,
  'Baixa cardinalidade e distribuição desigual.',
  {titulo:'Chave por agência',situacao:'Distribuição desigual.',skill:'chave',setup:{chave:2,shards:8,carga:100},rotulo:'chave = agência',
   ate:P=>(P.c.segErro||0)>=2,tempo:6,resultado:P=>`Quente ${Math.round(P.s.m.rHot*100)}%.`,
   erros:['Escolher a chave pelo organograma em vez do padrão de acesso.']})],

skills:[
 {id:'chave',nome:'Partition key e hot partition',curto:'Chave',
  main:Q('Chave = data concentra escrita. Qual chave espalha e mantém o extrato num shard?',['agência','user_id/conta (hash)','data + hora'],1,'Alta cardinalidade e acesso local.',
   {setup:{chave:0,shards:8,carga:100},rotulo:'chave = data',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Quente ${Math.round(P.s.m.rHot*100)}%.`}),
  nar:Q('Hot partition é…',['Um shard com carga desproporcional','Shard com SSD','Réplica atrasada'],0,'Carga concentrada.'),
  devil:Q('Com hash(user_id), uma empresa com milhões de lançamentos é problema?',['Não','Sim: hot key; use subchave (conta#bucket) ou isolamento','Só no Mongo'],1,'Hash espalha chaves, não a carga de uma chave.'),
  explica:'Boa <b>partition key</b>: alta cardinalidade, distribuição uniforme, não monotônica, e que deixe as consultas mais frequentes num shard. <b>Hot key</b> exige tratamento específico (write sharding, cache, isolamento).',
  reteste:Q('Sequência auto-incremental como chave de range sharding…',['Distribui bem','Concentra escrita no último range','Indiferente'],1,'Monotônica.'),
  tarefa:{texto:'Com <b>até 8 shards</b> e 100 mil ops/s, fique 10 segundos sem throttling e abaixo de 80%.',setup:{chave:0,shards:8,carga:100},restricao:c=>c.shards<=8&&c.carga>=100,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'O problema não é a quantidade de shards; é quem vai para onde.',ok:'Carga espalhada pela chave certa.'}},
 {id:'resharding',nome:'Consistent hashing e resharding',curto:'Resharding',
  main:Q('Com hash mod N, adicionar 1 shard a 8 move…',['~1/9 das chaves','~8/9 das chaves','Nenhuma'],1,'Quase tudo muda de destino.',
   {setup:{consistente:false,shards:8,carga:100},rotulo:'8 shards, mod N',ate:P=>(P.c.calc||0)>=3,tempo:3,resultado:P=>`De 8 para 9: mod N move ${Math.round(fracMod(8,9)*100)}%; consistent ~${Math.round(100/9)}%.`}),
  nar:Q('No consistent hashing, um nó novo recebe…',['Todas as chaves','As chaves do trecho do anel antes dele (~1/N)','Nenhuma'],1,'Só o vizinho cede.'),
  devil:Q('Com consistent hashing, resharding vira grátis?',['Sim','Não: ainda há cópia online, corte, verificação e desbalanceamento sem nós virtuais','Sim, o banco faz'],1,'Menos dados movidos, mesma disciplina operacional.'),
  explica:'<b>Hash mod N</b> remapeia quase tudo quando N muda. <b>Consistent hashing</b> (ou partições lógicas fixas mapeadas para nós) move ~1/N. Nós virtuais equilibram. Resharding real exige cópia online, corte e rollback.',
  reteste:Q('4.096 partições lógicas em 8 nós; adiciona-se um nó. Move-se…',['Tudo','~1/9 das partições','1 partição'],1,'Mapa muda pouco.'),
  tarefa:{texto:'Cresça de 8 para <b>pelo menos 12 shards</b> movendo no total <b>≤ 60%</b> das chaves.',setup:{consistente:false,shards:8,carga:100},check:P=>P.s.n>=12&&P.s.reshards>=1&&P.s.movedTotal<=.6,
   dica:'Decida o método de distribuição antes de mexer nos shards. Se já moveu com mod N, volte para 8 shards e Reinicie o palco.',ok:'Crescimento com movimentação mínima.'}},
 {id:'replicas',nome:'Read replicas e consistência',curto:'Réplicas',
  main:Q('Saldo pós-transferência na réplica. O que preserva read-your-writes sem perder as réplicas?',['Desligar réplicas','Ler saldo pós-escrita na primária e o resto na réplica','Réplica com mais CPU'],1,'Roteamento por necessidade.',
   {setup:{saldoReplica:true,carga:160,shards:8},rotulo:'saldo na réplica',ate:P=>(P.c.velho||0)>=2,tempo:5,resultado:P=>`${P.c.velho||0} s com saldo velho.`}),
  nar:Q('Réplicas de leitura multiplicam…',['Escrita','Leitura','As duas'],1,'Toda escrita vai à primária e é replicada.'),
  devil:Q('Réplica síncrona resolve tudo?',['Sim','Elimina o atraso, mas soma latência e acopla a disponibilidade da escrita à réplica','Sim, sem custo'],1,'Trade-off clássico.'),
  explica:'<b>Réplicas</b> escalam leitura e chegam com <b>atraso</b>. Leituras que precisam refletir a própria escrita vão à <b>primária</b> (ou esperam a posição do log); histórico e listas vão à réplica.',
  reteste:Q('Extrato dos últimos 90 dias na réplica é…',['Proibido','Aceitável se o atraso tolerado for de segundos','Obrigatório'],1,'Depende do requisito.'),
  tarefa:{texto:'Com <b>160 mil ops/s</b>, até 8 shards e pelo menos 1 réplica, fique 10 segundos saudável <b>sem saldo velho</b>.',setup:{saldoReplica:true,carga:160,shards:8},restricao:c=>c.replicas>=1&&c.carga>=160&&c.shards<=8,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'Nem toda leitura tolera atraso.',ok:'Réplicas aliviam a primária; leitura pós-escrita consistente.'}},
 {id:'busca',nome:'Search engine e cópias derivadas',curto:'Busca',
  main:Q('Busca textual com LIKE em todos os shards. O que muda o custo?',['Mais shards','Search engine alimentado por CDC','Índice B-tree'],1,'Índice invertido numa cópia derivada.',
   {setup:{busca:false,carga:100,shards:8},rotulo:'LIKE',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Quente ${Math.round(P.s.m.rHot*100)}%.`}),
  nar:Q('Scatter-gather significa…',['Consultar um shard','Consultar todos e juntar','Cache'],1,'Custo cresce com N.'),
  devil:Q('O search engine pode ser a fonte da verdade do extrato?',['Sim','Não: é cópia eventual; a verdade é o ledger','Sim, se replicado'],1,'Derivado se reconstrói da fonte.'),
  explica:'Consultas que não seguem a partition key (texto, filtros livres, agregações globais) vão para <b>cópias derivadas</b> especializadas (search, analytics), alimentadas por <b>CDC</b> ou eventos, com atraso medido.',
  reteste:Q('CDC atrasou 2 minutos. O app deve…',['Esconder o problema','Mostrar “atualizado há X” e alarmar','Ler o ledger com LIKE'],1,'Atraso visível.'),
  tarefa:{texto:'Com <b>100 mil ops/s</b>, fique 10 segundos saudável mantendo a busca textual funcionando.',setup:{busca:false,carga:100,shards:8},restricao:c=>c.carga>=100,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'Adicionar shards ajuda a busca por LIKE?',ok:'Busca fora do ledger; shards livres para o que é deles.'}},
 {id:'poliglota',nome:'Persistência poliglota',curto:'Poliglota',
  main:Q('PDFs como BLOB e sem cache. Qual par de mudanças alivia o banco?',['Mais CPU','Object storage para PDFs + Redis para leituras repetidas','Trocar tudo por MongoDB'],1,'Cada acesso no lugar adequado.',
   {setup:{obj:false,redis:false,carga:160,shards:8},rotulo:'tudo no banco',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Quente ${Math.round(P.s.m.rHot*100)}%.`}),
  nar:Q('Onde guardar arquivos de 20 KB a 3,6 PB/ano?',['No banco','Object storage com referência no banco','Redis'],1,'Barato e durável.'),
  devil:Q('Mais sistemas = mais robustez?',['Sim','Não necessariamente: cada um traz operação, cópias e divergência; use quando o acesso justifica','Sim, sempre'],1,'Poliglota tem custo.'),
  explica:'<b>Persistência poliglota</b>: relacional para a verdade transacional; cache para leituras repetidas; object storage para arquivos; search para texto. Um <b>dono da verdade</b>, demais cópias derivadas e reconstruíveis.',
  reteste:Q('Redis como cache do perfil caiu. O que acontece?',['Perda de dados','Cache frio; banco recebe mais carga até aquecer','Nada'],1,'Fonte da verdade intacta.'),
  tarefa:{texto:'Com <b>160 mil ops/s</b>, até 8 shards e até 2 réplicas, fique 10 segundos saudável com <b>≤ 200 TB/ano</b> no banco.',setup:{obj:false,redis:false,carga:160,shards:8},restricao:c=>c.carga>=160&&c.shards<=8&&c.replicas<=2,check:P=>{const w=P.w.seg||[];return P.cfg.obj&&w.length>=10&&w.every(x=>x==='ok')},
   dica:'Dois padrões de acesso estão no lugar errado.',ok:'Cada dado no armazenamento que combina com seu acesso.'}}],

diagnostico:[
 Q('Melhor partition key para transações por conta:',['data','conta_id com hash','agência','Não sei'],1,'',{skill:'chave'}),
 Q('Hash mod N ao adicionar um nó move…',['~1/N','Quase tudo','Nada','Não sei'],1,'',{skill:'resharding'}),
 Q('Réplica assíncrona pode…',['Perder escrita confirmada na primária','Retornar dado atrasado','Aceitar escrita','Não sei'],1,'',{skill:'replicas'}),
 Q('Busca textual em extrato de 500 M usuários:',['LIKE no ledger','Search engine derivado','Redis','Não sei'],1,'',{skill:'busca'}),
 Q('Comprovantes em PDF devem ficar em…',['BLOB','Object storage','Redis','Não sei'],1,'',{skill:'poliglota'})],

final:{pergunta:Q('4 shards por data, mod N, sem réplicas, sem cache, LIKE e BLOB, a 200 mil ops/s. O que você muda primeiro?',['Número de shards','A partition key, porque define se adicionar shards ajuda','Redis','Search'],1,'Com chave monotônica, mais shards não aliviam o quente.',
  {setup:{carga:200,shards:4,chave:0,consistente:false,replicas:0,saldoReplica:true,redis:false,busca:false,obj:false},rotulo:'tudo errado',tempo:4}),
 tarefa:{texto:'Prova: armazenamento para <b>500 milhões de usuários</b> a <b>200 mil ops/s</b> (até 16 shards, até 3 réplicas). Requisitos: distribuição que permita crescer (≥ 8 shards, consistent hashing; se fizer resharding, mova ≤ 80% no total), saldo pós-escrita atualizado, busca textual, ≤ 200 TB/ano no banco e 10 segundos seguidos saudáveis.',
  setup:{carga:200,shards:4,chave:0,consistente:false,replicas:0,saldoReplica:true,redis:false,busca:false,obj:false},
  restricao:c=>c.carga>=200&&c.shards<=16&&c.replicas<=3,
  check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')&&P.s.n>=8&&P.cfg.consistente&&P.cfg.obj&&(P.s.reshards===0||P.s.movedTotal<=.8)},
  dica:'Ordem sugerida: método de distribuição e chave, depois shards, depois réplicas e rota do saldo, cache, busca e arquivos.',ok:'Chave certa, crescimento barato, leitura escalada sem saldo velho e cada acesso no armazenamento adequado.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'percurso',itens:[
  {nome:'1. Fintech com 2 milhões de usuários',passos:[{fase:'Contexto',d:'200 GB, 500 escritas/s.'},{fase:'Decisão',d:'Um PostgreSQL com réplica, partições por mês, PDFs em object storage.'},{fase:'Trade-off',d:'Sem sharding: simples; revisar em 10×.'}],fim:'Operação mínima.',risco:'Shardar cedo e pagar complexidade sem necessidade.'},
  {nome:'2. Extrato pesquisável',passos:[{fase:'Contexto',d:'LIKE no extrato derruba a réplica.'},{fase:'Decisão',d:'CDC → OpenSearch com texto e filtros; API mostra atraso.'},{fase:'Trade-off',d:'Cluster de busca e reconciliação.'}],fim:'Réplica estável; busca rica.',risco:'Esquecer de remover dados pessoais desnecessários do índice.'},
  {nome:'3. 500 milhões de usuários',passos:[{fase:'Contexto',d:'900 TB retidos; 58 mil escritas/s de pico.'},{fase:'Decisão',d:'Federação por domínio, ledger sharded por hash(conta) com partições lógicas, réplicas, cache, busca, object storage, arquivamento frio.'},{fase:'Trade-off',d:'Transferência entre shards vira processo em etapas; vários sistemas.'}],fim:'Crescimento incremental sem big-bang.',risco:'Consultas globais direto nos shards.'}]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['Shard','Partição horizontal dos dados num nó próprio.'],
  ['Partition key','Atributo que decide o shard/partição de um registro.'],
  ['Consistent hashing','Mapeamento em anel que minimiza movimentação ao mudar nós.'],
  ['Nó virtual (vnode)','Vários pontos por nó no anel para equilibrar carga.'],
  ['Read replica','Cópia para leitura, normalmente assíncrona.'],
  ['CDC','Change Data Capture: leitura do log de mudanças do banco para alimentar outros sistemas.'],
  ['Federação','Separar bancos por domínio/função.'],
  ['Write sharding','Sufixo na chave para espalhar uma chave quente.']]},
 {tipo:'lista',titulo:'Fontes e leitura',itens:['AWS — DynamoDB Developer Guide: “Constraints” (item até 400 KB) e “Burst and adaptive capacity” (3.000 RCU/1.000 WCU por partição), consultados em dez/2026.','Karger et al. — “Consistent Hashing and Random Trees”, STOC 1997.','DeCandia et al. — “Dynamo: Amazon’s Highly Available Key-value Store”, SOSP 2007.','Documentação do PostgreSQL — Table Partitioning e replicação; documentação do MongoDB — Sharding e shard keys (confira versões atuais).','Martin Kleppmann — Designing Data-Intensive Applications, caps. 5 e 6 (replicação e particionamento).']}],
mapa:[
 {tipo:'lista',titulo:'Onde este lab se encaixa',itens:['<b>Antes:</b> SD fundamentos, Acoplamento, Sync × async, Escalabilidade.','<b>Este lab:</b> modelos de dados, sharding, partition key, consistent hashing, réplicas, federação, poliglota.','<b>Aprofundamentos:</b> Fundamentos de Sistemas Distribuídos (CAP/PACELC, quorum), Cache, Performance de Banco, Migrations e CDC, Dinheiro e Ledger, Sagas.']},
 {tipo:'tabela',titulo:'Padrão de acesso → armazenamento',head:['Acesso','Armazenamento'],rows:[['Transação com invariantes','Relacional'],['Get por chave, sub-ms','Redis/chave-valor'],['Agregado flexível','Documento'],['Escrita massiva por partição','Wide-column'],['Texto e filtros','Search engine'],['Arquivo','Object storage'],['Relações de vários saltos','Grafo']]}]
};
})();
