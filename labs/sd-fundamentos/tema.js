/* Tema: System Design — fundamentos e metodologia (trilha System Design Engineering, parte 1). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const NS='Não sei';
const SLO=300; // ms, SLO hipotético de p99 do POST /transferencias
const lat=c=>60+(c.afFora?0:c.afMs)+(c.notifSync?120:0)+(c.lagRep===0?40:0);

/* ---------- simulação ----------
 Cada token é uma transferência (ou seu retry). Tudo é determinístico: a cada 4ª transferência a resposta
 se perde na rede (timeout ambíguo). Latência é a soma de etapas hipotéticas, não um benchmark. */
function nova(P){const s=P.s;s.n++;chega(P,s.n,false)}
function chega(P,n,ret){const c=P.cfg;
 P.path(['app','gw','trf'],ret?'mid':'ok',()=>{
  if(ret&&c.idem){P.count('dedup');P.log('deduplicada',{n});P.path(['trf','gw','app'],'mid');return}
  if(c.afFora){
   if(c.failClosed){P.send('trf','af','blocked');P.count('neg');P.log('negada',{n,motivo:'antifraude indisponível'});P.path(['trf','gw','app'],'mid');if(!ret)P.win('tx','mid');return}
   P.count('semAF');P.log('sem-analise',{n});grava(P,n,ret,true);return}
  P.send('trf','af','ok',()=>P.send('af','trf','ok',()=>grava(P,n,ret,false)))})}
function grava(P,n,ret,semAF){const c=P.cfg,s=P.s;
 P.send('trf','db',ret||semAF?'fail':'ok',()=>{
  if(ret){P.count('dup');P.log('duplicada',{n});P.win('tx','fail');P.flash('db','alert');return}
  P.count('ok');s.ver++;P.send('db','rep',c.lagRep>0?'mid':'ok');
  const slo=lat(c)>SLO;if(slo){P.count('slo');P.log('fora-slo',{n,ms:lat(c)})}
  notifica(P,n,okN=>{
   const velho=c.lerReplica&&c.lagRep>0;
   if(velho){P.count('velho');P.log('saldo-velho',{n});P.send('trf','rep','mid')}else P.send('trf','db','ok');
   let k=semAF||!okN?'fail':(slo||velho)?'mid':'ok';
   const perdida=n%4===0;
   if(!okN){P.count('erro');P.log('erro-pos-commit',{n})}
   if(!okN||perdida){
    P.send('trf','gw','fail',()=>{if(c.retry)chega(P,n,true);else if(okN){P.count('erro');P.log('status-desconhecido',{n})}});
    if(okN&&!c.retry&&k==='ok')k='mid'}
   else P.path(['trf','gw','app'],k==='fail'?'fail':'ok');
   P.win('tx',k)})})}
function notifica(P,n,cb){const c=P.cfg,s=P.s;
 if(c.notifSync){P.send('trf','notif',c.notifFora?'fail':'ok',()=>cb(!c.notifFora));return}
 cb(true);P.send('trf','fila','ok',()=>{if(c.notifFora){s.fila++;P.flash('fila','mid')}else P.send('fila','notif','ok')})}

const palco={
 nodes:[
  {id:'af',label:'Antifraude',x:.88,y:.16},
  {id:'app',label:'App',x:.1,y:.5},{id:'gw',label:'Gateway',x:.36,y:.5},{id:'trf',label:'Transfer.',x:.62,y:.5},{id:'db',label:'Ledger DB',x:.88,y:.5},
  {id:'notif',label:'Notific.',x:.36,y:.84},{id:'fila',label:'Fila',x:.62,y:.84},{id:'rep',label:'Réplica',x:.88,y:.84}],
 edges:[{from:'app',to:'gw'},{from:'gw',to:'trf'},{from:'trf',to:'af'},{from:'trf',to:'db'},{from:'db',to:'rep'},{from:'trf',to:'rep',dash:true,show:c=>c.lerReplica},
  {from:'trf',to:'fila',show:c=>!c.notifSync},{from:'fila',to:'notif',show:c=>!c.notifSync},{from:'trf',to:'notif',dash:true,show:c=>c.notifSync}],
 defaults:{tps:3,idem:true,retry:true,afMs:120,afFora:false,failClosed:true,notifSync:false,notifFora:false,lerReplica:false,lagRep:1},
 controls:[
  {type:'range',key:'tps',label:'Transferências (ritmo do palco)',min:1,max:10},
  {type:'toggle',key:'idem',label:'Idempotency-Key'},
  {type:'toggle',key:'retry',label:'App reenvia no timeout'},
  {type:'range',key:'afMs',label:'Latência do antifraude',min:50,max:500,step:50,fmt:v=>v+' ms'},
  {type:'toggle',key:'afFora',label:'Antifraude fora do ar'},
  {type:'toggle',key:'failClosed',label:'Se o antifraude cair',onTxt:'nega (fail-closed)',offTxt:'aprova (fail-open)'},
  {type:'toggle',key:'notifSync',label:'Notificação',onTxt:'síncrona no fluxo',offTxt:'assíncrona via fila'},
  {type:'toggle',key:'notifFora',label:'Notificação fora do ar'},
  {type:'toggle',key:'lerReplica',label:'Saldo pós-transferência lido da',onTxt:'réplica',offTxt:'primária'},
  {type:'range',key:'lagRep',label:'Atraso da réplica',min:0,max:5,fmt:v=>v?v+' s':'síncrona'}],
 presets:[
  {label:'Sem Idempotency-Key',cfg:{idem:false}},
  {label:'Antifraude lento + notificação síncrona',cfg:{afMs:250,notifSync:true}},
  {label:'Antifraude fora, fail-open',cfg:{afFora:true,failClosed:false}},
  {label:'Notificação síncrona e fora',cfg:{notifSync:true,notifFora:true}},
  {label:'Saldo lido da réplica',cfg:{lerReplica:true,lagRep:3}}],
 counters:[
  {key:'ok',label:'Efetivadas'},
  {key:'dup',label:'Duplicadas',tone:'fail'},
  {key:'semAF',label:'Sem antifraude',tone:'fail'},
  {key:'slo',label:'Fora do SLO 300 ms',tone:'fail'},
  {key:'erro',label:'Erro/negada ao cliente',get:P=>String((P.c.erro||0)+(P.c.neg||0)),dep:['erro','neg'],tone:'mid'},
  {key:'velho',label:'Saldo velho lido',tone:'mid'}],
 windows:[{key:'tx',label:'Últimas transferências',size:10}],
 legend:[['ok','efetivada e confirmada'],['mid','retry, deduplicada, negada ou saldo velho'],['fail','duplicada, sem análise ou erro após débito'],['mute','barrada']],
 configNome:'decisões de design (simulação)',
 init(P){return {n:0,ver:0,fila:0}},
 tick(P){const c=P.cfg,s=P.s;P.every('tx',3/c.tps,()=>nova(P));
  if(!c.notifFora&&s.fila>0)P.every('drena',.4,()=>{s.fila--;P.send('fila','notif','mid')})},
 paint(P){const c=P.cfg,s=P.s;
  P.node('app',{st:'idle',sub:c.retry?'retry ligado':'sem retry'});
  P.node('gw',{st:'on',sub:c.idem?'exige chave':'sem chave'});
  P.node('trf',{st:'on',sub:'~'+lat(c)+' ms'});
  P.node('af',{st:c.afFora?'off':c.afMs>200?'mid':'on',sub:c.afFora?(c.failClosed?'fora · nega':'fora · aprova'):c.afMs+' ms'});
  P.node('db',{st:P.c.dup?'alert':'on',sub:s.ver+' commits'});
  P.node('rep',{st:c.lagRep>0?'mid':'on',sub:c.lagRep?'atraso '+c.lagRep+' s':'síncrona'});
  P.node('fila',{st:c.notifSync?'off':s.fila?'mid':'on',sub:c.notifSync?'sem uso':s.fila+' pendentes'});
  P.node('notif',{st:c.notifFora?'off':'on',sub:c.notifFora?'fora':(c.notifSync?'no fluxo':'consome fila')})},
 configText(c){return ['# Decisões de design do POST /transferencias (simulação didática)',
  'api:',
  '  idempotency_key_obrigatoria: '+c.idem+'   # Idempotency-Key no header',
  '  slo_p99_ms: '+SLO,
  'cliente:',
  '  retry_em_timeout: '+c.retry,
  'antifraude:',
  '  latencia_ms: '+c.afMs+'   # restrição: serviço de terceiro',
  '  disponivel: '+!c.afFora,
  '  politica_indisponivel: '+(c.failClosed?'fail-closed  # nega':'fail-open    # aprova sem análise'),
  'notificacao:',
  '  modo: '+(c.notifSync?'sincrono      # dentro da transação de request':'assincrono    # outbox → fila'),
  '  disponivel: '+!c.notifFora,
  'leitura_saldo_pos_transferencia: '+(c.lerReplica?'replica':'primaria'),
  'replicacao: '+(c.lagRep?'assincrona  # atraso ~'+c.lagRep+' s':'sincrona    # +40 ms na escrita'),
  '# latência estimada do caminho síncrono: '+lat(c)+' ms'].join('\n')},
 leitura(P){const c=P.cfg,t=[];
  t.push(`Caminho síncrono estimado: <b>${lat(c)} ms</b> (SLO ${SLO} ms). ${P.c.ok||0} transferência(s) efetivadas.`);
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> débito(s) em dobro: o retry depois de timeout virou uma segunda transferência.`);
  if(P.c.dedup)t.push(`${P.c.dedup} retry(s) deduplicados pela Idempotency-Key.`);
  if(P.c.semAF)t.push(`<b>${P.c.semAF}</b> aprovadas sem análise de fraude (fail-open).`);
  if(P.c.neg)t.push(`${P.c.neg} negadas por indisponibilidade do antifraude (fail-closed).`);
  if(P.c.erro)t.push(`<b>${P.c.erro}</b> resposta(s) de erro ou status desconhecido, algumas com o dinheiro já debitado.`);
  if(P.c.velho)t.push(`${P.c.velho} leitura(s) de saldo antes de a réplica receber o débito.`);
  if(P.s.fila)t.push(`${P.s.fila} notificação(ões) esperando na fila; a transferência não esperou por elas.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows)=>rows.map(r=>({t:r[0],d:r[1],foco:r[2],caminho:r[3],tipo:r[4],code:r[5]}));

window.TEMA={
id:'sd-fundamentos',titulo:'System Design: fundamentos e metodologia',curto:'SD: fundamentos',alvo:4,
premissa:'Nível assumido: dev backend intermediário (Java/Spring, REST, banco relacional). Domínio: Banco Aurora, um banco fictício com regras públicas genéricas. Latências, volumes e custos do lab são hipotéticos e estão marcados como tal.',
palco,
inicio:{titulo:'Design de sistema começa na pergunta, não no diagrama',
 lead:'“O cliente quer transferir dinheiro” não é requisito suficiente. System design é transformar um pedido vago em requisitos verificáveis, escolher a arquitetura mais simples que os atende e justificar cada trade-off. Neste lab você projeta o serviço de transferências do Banco Aurora a partir de requisitos incompletos.',
 pontos:[['Funcional × não funcional','Funcional diz o que o sistema faz (debitar, creditar, consultar). Não funcional diz quão bem: latência, disponibilidade, consistência, segurança, auditoria. A maioria das decisões de arquitetura vem dos não funcionais.'],
  ['Atributos mensuráveis','“Rápido” não é requisito; “p99 ≤ 300 ms para 99,9% das janelas de 5 min” é. Sem número, não há como provar que o design atende.'],
  ['Restrições','Coisas que você não escolhe: antifraude de terceiro com 120–250 ms, banco já existente, regulação, orçamento, time de 6 pessoas.'],
  ['Trade-off explícito','Toda decisão compra algo e paga algo. Notificar de forma assíncrona compra disponibilidade e latência; paga consistência eventual e operação de fila.'],
  ['Prova deste lab','Partindo de requisitos incompletos, você corrige o design até nenhuma transferência duplicar, nenhuma passar sem antifraude e o p99 caber no SLO.']]},
labIntro:'Cada token é uma transferência. A cada 4ª, a resposta se perde na rede (timeout ambíguo) e o app pode reenviar. Mexa nas decisões (aba Controles) e veja quais requisitos quebram. O trecho de configuração mostra a latência estimada do caminho síncrono.',

context:[
 {titulo:'Pedido vago, design ingênuo',cfg:{idem:false,notifSync:true,afMs:200},
  texto:'O PO pediu: “transferir entre contas, com notificação”. O time ligou tudo em série: antifraude, débito, notificação, resposta. Funciona no caminho feliz, mas o caminho síncrono soma 380 ms e o app reenvia quando a resposta some.',olhe:'o contador “Fora do SLO” e os primeiros débitos em dobro.',foco:['trf','notif']},
 {titulo:'O timeout ambíguo',cfg:{idem:false,tps:4},
  texto:'Timeout não diz se o débito aconteceu. O app reenvia e o servidor trata como pedido novo: dinheiro sai duas vezes. O requisito escondido era “uma intenção do cliente gera no máximo um débito”.',olhe:'tokens vermelhos chegando ao Ledger DB e o contador “Duplicadas”.',foco:['app','db']},
 {titulo:'Requisito vira mecanismo',cfg:{idem:true,tps:4},
  texto:'Com Idempotency-Key, o retry carrega a mesma chave; o servidor devolve o resultado guardado em vez de debitar de novo. O requisito não funcional virou uma decisão verificável.',olhe:'tokens violeta (retries) voltando sem tocar o banco e “Duplicadas” parado.',foco:['gw','trf']},
 {titulo:'Dependência no caminho errado',cfg:{notifSync:true,notifFora:true},
  texto:'A notificação estava dentro do request. Ela caiu: o débito já foi gravado, mas o cliente recebe erro. Uma dependência que não precisa da resposta imediata virou ponto único de falha.',olhe:'erros ao cliente com o contador de efetivadas subindo ao mesmo tempo.',foco:['notif','trf']},
 {titulo:'Tira do caminho síncrono',cfg:{notifSync:false,notifFora:true},
  texto:'Notificação assíncrona: a transferência grava o evento e responde; a fila guarda as mensagens enquanto o serviço está fora. Custo: o push chega depois (consistência eventual) e agora há fila para operar.',olhe:'a Fila acumulando pendentes e as transferências seguindo azuis.',foco:['fila']},
 {titulo:'Antifraude cai: qual política?',cfg:{afFora:true,failClosed:false},
  texto:'Antifraude não pode sair do caminho síncrono: a decisão precisa vir antes do débito. Quando ele cai, o requisito decide: fail-open aprova sem análise; fail-closed nega. Não há resposta técnica “certa” sem a regra do negócio.',olhe:'o contador “Sem antifraude” e, depois de virar a política, as negadas em violeta.',foco:['af']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é system design','<p>Projetar a estrutura de um sistema (componentes, dados, comunicação, falhas) para atender requisitos funcionais e de qualidade sob restrições reais. O resultado é um conjunto de decisões justificadas, não um desenho bonito.</p>'],
  ['Por que existe como disciplina','<p>Em escala, o código correto não basta: a mesma função quebra por timeout, retry, réplica atrasada, pico de tráfego ou dependência fora do ar. System design antecipa esses comportamentos antes de virarem incidente.</p>'],
  ['Requisito funcional','<p>Comportamento observável: “cliente transfere entre contas do mesmo banco”, “consulta comprovante”, “recebe notificação”. Testável com casos de uso.</p>'],
  ['Requisito não funcional (atributo de qualidade)','<p>Como o sistema se comporta: latência (p50/p99), throughput, disponibilidade, durabilidade, consistência, segurança, auditabilidade, custo, operabilidade. Precisa de número e de condição de medição.</p><p class="muted">ISO/IEC 25010 cataloga atributos de qualidade; o método ATAM (SEI) usa cenários de qualidade “estímulo → resposta → medida”.</p>'],
  ['Restrição','<p>Decisão já tomada fora do seu controle: tecnologia mandatória, fornecedor, orçamento, prazo, regulação, skills do time. Restrição não se negocia na entrevista; requisito, às vezes, sim.</p>'],
  ['Trade-off','<p>Ganhar uma propriedade custando outra. Exemplos deste lab: assíncrono (+disponibilidade, −consistência imediata); fail-closed (+segurança, −conversão); réplica síncrona (+leitura atualizada, +40 ms na escrita).</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Tudo síncrono no request','A resposta depende do resultado de cada etapa (antifraude, débito)','A etapa é efeito colateral que pode atrasar (notificação, analytics)','Simples de raciocinar; latência soma e cada dependência derruba o fluxo'],
   ['Núcleo síncrono + efeitos assíncronos (outbox → fila)','O cliente precisa da confirmação do débito, mas não do push','Etapas precisam de atomicidade forte entre si e não há como reconciliar','Isola falhas e reduz p99; paga consistência eventual, fila e deduplicação no consumidor'],
   ['Fail-closed na dependência crítica','Risco de fraude/regulatório maior que perda de conversão','Indisponibilidade frequente da dependência e valor baixo por operação','Segurança; paga disponibilidade percebida (negadas)'],
   ['Fail-open com limite','Negócio aceita risco limitado (ex.: valor baixo, cliente antigo)','Não há como detectar e reverter fraude depois','Disponibilidade; paga risco e exige regra clara, auditoria e reconciliação'],
   ['Não introduzir componente novo','Requisitos atuais cabem num serviço e num banco','Já existe dor medida (pico, falha recorrente)','Menos operação; pode exigir redesign quando a escala mudar']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Timeout ambíguo','<p>O cliente não sabe se o débito ocorreu. Sem idempotência, retry = débito duplo. Detecção: conciliação de lançamentos por chave de intenção. Recuperação: estorno + correção do contrato (Idempotency-Key com TTL e escopo por cliente). Aprofundado no lab de Idempotência.</p>'],
   ['Erro depois do commit','<p>Dependência síncrona após gravar (notificação) falha e o cliente recebe 500 com o dinheiro já debitado. Sintoma: reclamação “deu erro mas saiu da conta”. Correção: tirar o efeito colateral do caminho síncrono e responder com o estado real.</p>'],
   ['Leitura da réplica atrasada','<p>Read-your-writes quebra: o cliente transfere e vê o saldo antigo. Custo operacional: monitorar lag de replicação e rotear leituras pós-escrita para a primária ou por sessão.</p>'],
   ['Custo de operar a fila','<p>Lag, DLQ, reprocessamento, deduplicação no consumidor e alarmes. Assíncrono não é grátis: troca falha visível por backlog que precisa ser observado.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Requisito: “nenhuma transferência pode ser efetivada sem análise de fraude; notificação pode chegar em até 1 minuto”. Classifique cada decisão.',itens:[
   ['Antifraude síncrono, fail-closed','Adequada','A decisão precede o débito e o requisito proíbe efetivar sem análise.'],
   ['Notificação síncrona no request','Inadequada','O requisito tolera 1 min; deixá-la no caminho síncrono adiciona latência e ponto de falha.'],
   ['Notificação via outbox + fila','Adequada','Atende o atraso tolerado e isola a falha; exige consumidor idempotente.'],
   ['Antifraude assíncrono depois do débito','Inadequada','Analisa depois que o dinheiro saiu; contraria o requisito.'],
   ['Retry do app sem Idempotency-Key','Inadequada','Timeout ambíguo vira débito duplicado.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',titulo:'Problem Statement, Requirements e Constraints',itens:[
   ['Problem Statement','<p>Banco Aurora (fictício) precisa de um serviço para transferências internas entre contas, via app, com notificação ao pagador e ao recebedor. O pedido original não traz volume, latência nem política de falha.</p>'],
   ['Requisitos funcionais','<ul><li>Transferir valor entre duas contas do banco.</li><li>Consultar status e comprovante da transferência.</li><li>Notificar pagador e recebedor.</li><li>Consultar saldo atualizado após a transferência.</li></ul>'],
   ['Requisitos não funcionais (propostos e validados com o PO)','<ul><li>Efeito único: uma intenção gera no máximo um débito.</li><li>Nenhuma transferência sem análise de fraude.</li><li>p99 do POST ≤ 300 ms; disponibilidade 99,9%/mês.</li><li>Saldo lido após a transferência reflete o débito (read-your-writes).</li><li>Notificação em até 60 s (eventual).</li><li>Trilha de auditoria imutável.</li></ul>'],
   ['Restrições','<ul><li>Antifraude de terceiro: 120–250 ms, sem SLA de 100%.</li><li>Banco relacional existente (PostgreSQL) com uma réplica assíncrona.</li><li>Time de 6 devs Java/Spring; sem orçamento para novo cluster na fase 1.</li></ul>']]},
  {tipo:'tabela',titulo:'Capacity Estimation (premissas hipotéticas, conta visível)',head:['Item','Premissa','Conta','Resultado'],rows:[
   ['Usuários ativos/dia','20 milhões (hipótese)','—','20 M'],
   ['Transferências/dia','2 por usuário ativo','20 M × 2','40 M/dia'],
   ['TPS médio','dia = 86.400 s','40 M ÷ 86.400','≈ 463 TPS'],
   ['TPS de pico','pico 10× a média (hipótese: dia de pagamento)','463 × 10','≈ 4,6 mil TPS'],
   ['Leituras de saldo','10 leituras por transferência','4,6 mil × 10','≈ 46 mil leituras/s no pico'],
   ['Armazenamento','~1 KB por transferência (registro + 2 lançamentos)','40 M × 1 KB × 365','≈ 14,6 TB/ano']],
   nota:'Números ilustrativos para treinar a conta. Em entrevista, diga as premissas em voz alta e arredonde.'},
  {tipo:'acordeao',titulo:'Architecture, Communication e Data Strategy',itens:[
   ['Architecture','<p>App → API Gateway (auth, rate limit) → Serviço de Transferências → Antifraude (síncrono) → Ledger (PostgreSQL, lançamentos de dupla entrada) → Outbox → Fila → Notificações. Monólito modular é suficiente na fase 1.</p>'],
   ['Communication','<p><b>Síncrono:</b> antifraude e débito (a resposta depende deles). <b>Assíncrono:</b> notificação, analytics, conciliação. Regra: só fica síncrono o que o cliente precisa saber agora.</p>'],
   ['Data Strategy','<p>Ledger append-only na primária; saldo derivado ou materializado na mesma transação. Leituras pós-escrita na primária; extrato histórico na réplica. Idempotency-Key com UNIQUE (cliente, chave) e resultado armazenado.</p>']]},
  {tipo:'tabela',titulo:'Failure Analysis',head:['Falha','Efeito sem mitigação','Mitigação'],rows:[
   ['Resposta perdida (timeout)','Débito duplicado no retry','Idempotency-Key + resultado guardado'],
   ['Antifraude fora','Fraude passa (fail-open) ou vendas perdidas (fail-closed)','Política explícita, circuit breaker, alarme'],
   ['Notificação fora','Erro após débito','Outbox + fila, consumidor idempotente'],
   ['Réplica atrasada','Saldo velho','Leitura pós-escrita na primária'],
   ['Primária cai','Indisponibilidade de escrita','Failover gerenciado; RPO/RTO no lab de SRE']]},
  {tipo:'acordeao',titulo:'Scalability, Security, Trade-off Matrix e Decision Record',itens:[
   ['Scalability','<p>4,6 mil TPS de escrita cabem em um PostgreSQL bem dimensionado com pool e índices (hipótese a validar com teste de carga). Escala horizontal do serviço stateless; leitura de histórico na réplica. Sharding só se a medição mostrar a primária saturada.</p>'],
   ['Security','<p>Autenticação forte do cliente, autorização por conta (dono da conta de origem), limites por transação, trilha de auditoria imutável, nenhum dado pessoal em log. Detalhes nos labs de OAuth2 e AppSec.</p>'],
   ['Trade-off Matrix','<table><tr><th>Decisão</th><th>Ganha</th><th>Paga</th></tr><tr><td>Notificação assíncrona</td><td>p99 e isolamento</td><td>eventual + fila</td></tr><tr><td>Fail-closed</td><td>nenhuma fraude sem análise</td><td>negadas no incidente</td></tr><tr><td>Leitura na primária</td><td>read-your-writes</td><td>carga na primária</td></tr><tr><td>Idempotency-Key</td><td>efeito único</td><td>tabela de chaves com TTL</td></tr></table>'],
   ['Decision Record (ADR-001)','<p><b>Contexto:</b> transferências com retry do app e dependências instáveis. <b>Decisão:</b> núcleo síncrono (antifraude fail-closed + débito idempotente); notificação por outbox. <b>Consequências:</b> p99 ≈ 180–260 ms (estimado), notificação eventual, fila a operar. <b>Revisar quando:</b> TPS de pico medido > 70% da capacidade testada.</p>']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Requisito × solução','“Usar Kafka” não é requisito. Requisito é “notificar em até 60 s mesmo com o serviço de push fora”.'],
  ['Restrição × preferência','“Temos que usar Oracle” só é restrição se for decisão tomada; senão é preferência a discutir.'],
  ['Latência média × p99','A média esconde a cauda; SLO de API costuma usar percentil.'],
  ['Disponibilidade × consistência','Responder sempre pode significar responder com dado velho; o requisito define qual dói menos.']]}],

passosCfg:{},
passos:[
 {titulo:'Roteiro de entrevista (45 min)',intro:'Uma sequência que funciona em entrevista e em design review. O palco destaca onde cada etapa atua.',passos:fl([
  ['1. Esclarecer (5 min)','Pergunte escopo, usuários, volume, latência, consistência e o que é fora de escopo. “Transferência para outro banco entra?” “Notificação é obrigatória?”',['app','trf']],
  ['2. Requisitos e números (5 min)','Liste funcionais e não funcionais com número. Faça a estimativa com premissas faladas: 40 M/dia → ~463 TPS médio → ~4,6 mil no pico.',['trf']],
  ['3. API e modelo de dados (5 min)','POST /transferencias com Idempotency-Key; tabelas transferencia, lancamento, idempotencia.',['gw','db'],['gw','trf','db'],'ok','POST /transferencias\nIdempotency-Key: 7f3c…\n{ "origem":"A-1", "destino":"B-2", "valor":"150.00" }\n→ 201 { "id":"T-9", "status":"EFETIVADA" }'],
  ['4. Desenho de alto nível (10 min)','Caixas e setas do caminho síncrono e do assíncrono. Diga por que cada seta é síncrona ou não.',['trf','af','fila'],['trf','fila','notif']],
  ['5. Aprofundar (10 min)','Escolha os pontos de maior risco: timeout ambíguo, política do antifraude, read-your-writes.',['af','rep']],
  ['6. Gargalos e falhas (5 min)','Passe por cada dependência: e se cair? e se ficar lenta? e se duplicar?',['af','notif','rep'],null,'mid'],
  ['7. Fechar com trade-offs (5 min)','Resuma o que o design compra e paga, e o que você mudaria com 10× o volume.',['trf']]])},
 {titulo:'Caminho de uma transferência',passos:fl([
  ['App → Gateway','Request com token do cliente e Idempotency-Key gerada no app (UUID por intenção).',['app','gw'],['app','gw']],
  ['Gateway → Transferências','Autentica, aplica rate limit e repassa a chave.',['gw','trf'],['gw','trf']],
  ['Transferências → Antifraude','Síncrono: o débito depende da decisão. Timeout curto + política fail-closed.',['af'],['trf','af']],
  ['Transferências → Ledger DB','Uma transação local: verifica a chave, grava lançamentos e o evento na outbox.',['db'],['trf','db'],'ok','@Transactional\npublic Resultado transferir(Comando cmd){\n  var salvo = idem.buscar(cmd.cliente(), cmd.chave());\n  if (salvo.isPresent()) return salvo.get();   // retry\n  ledger.debitar(cmd.origem(), cmd.valor());\n  ledger.creditar(cmd.destino(), cmd.valor());\n  outbox.publicar(new TransferenciaEfetivada(...));\n  return idem.guardar(cmd, Resultado.efetivada());\n}'],
  ['Ledger → Réplica','Replicação assíncrona; a leitura logo após o débito vai para a primária.',['rep'],['db','rep'],'mid'],
  ['Outbox → Fila → Notificação','Relay publica o evento; o consumidor envia push e deduplica pelo id do evento.',['fila','notif'],['trf','fila','notif']]])},
 {titulo:'Do pedido vago ao requisito',passos:[
  {t:'“Tem que ser rápido”',d:'Pergunta: rápido para quem e medido como? Vira “p99 ≤ 300 ms no POST, medido no gateway”.',estado:['adjetivo','SLO mensurável']},
  {t:'“Não pode dar problema”',d:'Quais problemas? Débito duplicado, transferência sem análise, saldo errado. Cada um vira invariante testável.',estado:['desejo','invariantes']},
  {t:'“Tem que notificar”',d:'Em quanto tempo? Se falhar, a transferência falha? Resposta do PO: até 60 s; não bloqueia.',estado:['síncrono implícito','eventual explícito']},
  {t:'“Usa o antifraude”',d:'E se ele cair? O PO decide: nenhuma sem análise → fail-closed.',estado:['silêncio','política de falha']}]}],

cenarios:[
 Q('O app reenvia quando a resposta some, e a API não exige Idempotency-Key. O que aparece?',['Nada: o banco rejeita repetidos sozinho','Débitos em dobro a cada timeout ambíguo','O gateway bloqueia o retry','O antifraude barra o repetido'],1,
  'Sem chave de intenção, o servidor não distingue retry de pedido novo. Cada 4ª transferência perde a resposta e vira débito duplo.',
  {titulo:'Retry sem chave',situacao:'App com retry, API sem Idempotency-Key.',skill:'requisitos',setup:{idem:false,tps:5},rotulo:'sem Idempotency-Key',
   ate:P=>(P.c.dup||0)>=2,tempo:14,resultado:P=>`${P.c.dup||0} duplicada(s) em ${P.c.ok||0} efetivadas.`,
   erros:['Desligar o retry do app: o cliente fica sem saber o status e o usuário reenvia manualmente.','Confiar em “o banco não duplica” sem constraint de unicidade por intenção.']}),
 Q('Antifraude a 250 ms e notificação síncrona. O p99 estimado fica…',['Dentro do SLO de 300 ms','Acima: 60 + 250 + 120 = 430 ms','Igual, porque são em paralelo','Abaixo, porque a fila absorve'],1,
  'No caminho síncrono a latência soma. A notificação não precisa estar ali.',
  {titulo:'Latência somada',situacao:'Antifraude lento e notificação no request.',skill:'atributos',setup:{afMs:250,notifSync:true},rotulo:'tudo síncrono',
   ate:P=>(P.c.slo||0)>=3,tempo:10,resultado:P=>`${P.c.slo||0} transferência(s) acima de ${SLO} ms (estimado ${lat(P.cfg)} ms).`,
   erros:['Querer “otimizar o antifraude”: é restrição de terceiro.','Paralelizar notificação e débito: notificação de algo que pode não ter acontecido.']}),
 Q('O antifraude cai e a política é fail-open. O que o palco mostra?',['Todas negadas','Transferências efetivadas sem análise','A fila guarda até ele voltar','O gateway devolve 503'],1,
  'Fail-open mantém a conversão e paga risco. Se o requisito diz “nenhuma sem análise”, é violação.',
  {titulo:'Antifraude fora, fail-open',situacao:'Antifraude indisponível, política aprova.',skill:'restricoes',setup:{afFora:true,failClosed:false},rotulo:'fail-open',
   ate:P=>(P.c.semAF||0)>=3,tempo:10,resultado:P=>`${P.c.semAF||0} efetivada(s) sem análise.`,
   erros:['Achar que fail-open é sempre errado: há negócios que aceitam risco limitado com regra explícita.','Colocar o antifraude depois do débito “para não travar”.']}),
 Q('Notificação síncrona e fora do ar. O que o cliente vê?',['Sucesso, com push atrasado','Erro, com o dinheiro já debitado','Nada muda','A transferência é desfeita automaticamente'],1,
  'O commit já aconteceu quando a notificação falha. Erro após commit é o pior dos mundos: o cliente acha que não saiu e tenta de novo.',
  {titulo:'Erro depois do débito',situacao:'Notificação dentro do request e indisponível.',skill:'tradeoffs',setup:{notifSync:true,notifFora:true},rotulo:'notificação síncrona fora',
   ate:P=>(P.c.erro||0)>=3,tempo:10,resultado:P=>`${P.c.erro||0} erro(s) ao cliente com ${P.c.ok||0} débitos efetivados.`,
   erros:['Achar que @Transactional desfaz o débito: o erro vem depois do commit.','Responder 200 e “esquecer” a notificação: perde-se a mensagem sem fila.']}),
 Q('Mesma falha, mas notificação assíncrona via fila. E agora?',['Transferências seguem; fila acumula','Tudo trava','Notificações são perdidas','Duplica débito'],0,
  'A fila desacopla a disponibilidade. Quando o serviço volta, ela drena. O custo é atraso e operar a fila.',
  {titulo:'Fila absorve a falha',situacao:'Notificação fora, envio por fila.',skill:'tradeoffs',antes:{notifSync:true,notifFora:true},setup:{notifSync:false,notifFora:true},rotulo:'assíncrono',
   ate:P=>(P.s.fila||0)>=4,tempo:10,resultado:P=>`${P.c.ok||0} efetivadas; ${P.s.fila||0} notificação(ões) na fila.`,
   erros:['Esquecer de monitorar a fila: backlog silencioso vira notificação de ontem.']}),
 Q('Saldo lido da réplica com 3 s de atraso, logo após transferir. O que acontece?',['Saldo sempre certo','O cliente vê o saldo antigo','A transferência falha','A réplica rejeita a leitura'],1,
  'Replicação assíncrona quebra read-your-writes. Ler da primária logo após a escrita (ou replicação síncrona, que custa latência) resolve.',
  {titulo:'Saldo velho',situacao:'Leitura pós-transferência na réplica atrasada.',skill:'consistencia',setup:{lerReplica:true,lagRep:3},rotulo:'réplica atrasada',
   ate:P=>(P.c.velho||0)>=3,tempo:10,resultado:P=>`${P.c.velho||0} leitura(s) de saldo velho.`,
   erros:['Ler tudo da primária “por garantia”: satura a escrita sem necessidade.','Achar que réplica síncrona é grátis: soma latência em toda escrita.']}),
 Q('Sem retry no app e sem Idempotency-Key. O que muda?',['Nenhum problema','Sem duplicata, mas o cliente fica com status desconhecido','Duplica mais','O SLO quebra'],1,
  'Tirar o retry esconde o problema em vez de resolver: o cliente não sabe se o dinheiro saiu e vai tentar de novo pela interface.',
  {titulo:'Sem retry',situacao:'App sem reenvio, API sem chave.',skill:'requisitos',setup:{idem:false,retry:false,tps:5},rotulo:'sem retry',
   ate:P=>(P.c.erro||0)>=2,tempo:12,resultado:P=>`${P.c.erro||0} status desconhecido(s), ${P.c.dup||0} duplicadas.`,
   erros:['Considerar “zero duplicadas” como prova de correção sem olhar a experiência do cliente.']})],

skills:[
 {id:'requisitos',nome:'Requisito funcional × não funcional',curto:'Requisitos',
  main:Q('Qual destes é requisito NÃO funcional que obriga um mecanismo específico?',['Transferir entre contas','Uma intenção gera no máximo um débito, mesmo com retry','Mostrar comprovante','Usar Kafka'],1,'Efeito único é atributo de qualidade (correção sob falha) e exige Idempotency-Key.',
   {setup:{idem:false,tps:5},rotulo:'sem chave',ate:P=>(P.c.dup||0)>=1,tempo:10,resultado:P=>`${P.c.dup||0} duplicada(s).`}),
  nar:Q('Timeout no app significa que…',['O débito não aconteceu','O débito pode ou não ter acontecido','O servidor caiu'],1,'Timeout é ambíguo: a resposta pode ter se perdido depois do commit.'),
  devil:Q('Basta desligar o retry do app para não duplicar, certo?',['Certo','Não: o cliente fica sem status e reenvia manualmente; o requisito exige efeito único sob retry','Só em produção'],1,'O retry existe na vida real (app, usuário, proxy). O servidor precisa ser idempotente.'),
  explica:'<b>Funcional</b>: o que faz. <b>Não funcional</b>: quão bem, com número ou invariante. “No máximo um débito por intenção” vira <b>Idempotency-Key</b> com unicidade e resultado guardado. Requisitos não funcionais é que moldam a arquitetura.',
  reteste:Q('“Usar Redis” num documento de requisitos é…',['Requisito funcional','Requisito não funcional','Decisão de solução (ou restrição, se imposta)'],2,'Tecnologia é solução; o requisito é a propriedade que ela atende.'),
  tarefa:{texto:'Com o app reenviando nos timeouts, chegue a <b>8 transferências efetivadas</b> com <b>zero duplicadas</b>.',setup:{idem:false,tps:5},restricao:c=>c.retry,check:P=>(P.c.ok||0)>=8&&!P.c.dup,
   dica:'O retry vai continuar existindo. O que faz o servidor reconhecer que é a mesma intenção? Depois, Reiniciar palco.',ok:'Retries chegaram com a mesma chave e foram respondidos sem novo débito.'}},
 {id:'atributos',nome:'Atributos de qualidade mensuráveis',curto:'Atributos',
  main:Q('Com antifraude em 200 ms e notificação síncrona, qual etapa você tira do caminho síncrono?',['Antifraude','Débito','Notificação','Gateway'],2,'Só fica síncrono o que a resposta precisa. Notificação tolera atraso.',
   {setup:{afMs:200,notifSync:true},rotulo:'380 ms',ate:P=>(P.c.slo||0)>=2,tempo:8,resultado:P=>`${P.c.slo||0} acima do SLO; estimado ${lat(P.cfg)} ms.`}),
  nar:Q('Num caminho síncrono sequencial, a latência total é…',['A maior etapa','A soma das etapas','A média'],1,'Em série, soma.'),
  devil:Q('Média de 150 ms está ótima; não preciso de p99, certo?',['Certo','Não: a cauda é o que o cliente sente nas piores requisições e o que dispara timeouts e retries','Só em mobile'],1,'Percentis altos revelam fila e dependências lentas.'),
  explica:'Atributo de qualidade precisa de <b>número e medição</b>: “p99 ≤ 300 ms medido no gateway”. Para cumprir, reduza o que está <b>no caminho síncrono</b> (efeitos colaterais vão para fila) antes de otimizar restrições que você não controla.',
  reteste:Q('Antifraude é terceiro com 200 ms fixos. Para caber em 300 ms você…',['Pede para ele ser mais rápido','Tira do fluxo outras etapas que não precisam da resposta','Aumenta o SLO sem conversar'],1,'Restrição se respeita; o design se ajusta.'),
  tarefa:{texto:'Antifraude é restrição (≥ 200 ms). Faça <b>8 transferências</b> sem <b>nenhuma fora do SLO</b>.',setup:{afMs:200,notifSync:true},restricao:c=>c.afMs>=200&&c.retry,check:P=>(P.c.ok||0)>=8&&!P.c.slo,
   dica:'Qual etapa está no caminho síncrono sem precisar estar? Depois de mudar, Reiniciar palco.',ok:'Caminho síncrono só com o que a resposta exige; p99 estimado cabe no SLO.'}},
 {id:'restricoes',nome:'Restrições e política de falha',curto:'Restrições',
  main:Q('Requisito: “nenhuma transferência sem análise”. Antifraude caiu. Qual política?',['Fail-open','Fail-closed','Pular o antifraude por 5 min','Analisar depois do débito'],1,'O requisito escolhe a política; aqui, negar.',
   {setup:{afFora:true,failClosed:false},rotulo:'fail-open',ate:P=>(P.c.semAF||0)>=2,tempo:8,resultado:P=>`${P.c.semAF||0} sem análise.`}),
  nar:Q('Quem decide entre fail-open e fail-closed?',['O dev, pela facilidade','O dono do risco no negócio, com o time explicando o custo','O fornecedor'],1,'É decisão de risco, registrada em ADR.'),
  devil:Q('Fail-closed é sempre o mais seguro, então é sempre o certo?',['Sim','Não: pode parar o negócio; alguns produtos aceitam fail-open com limite de valor e reconciliação','Sim, por regulação'],1,'Depende do requisito e do apetite de risco.'),
  explica:'<b>Restrição</b> é o que você não muda (antifraude de terceiro). A <b>política de falha</b> de uma dependência crítica é requisito de negócio: fail-closed protege, fail-open preserva conversão. Sem requisito explícito, pergunte.',
  reteste:Q('Fail-open com limite de R$ 200 e conciliação posterior é…',['Sempre proibido','Uma opção válida se o negócio aceitar o risco e houver auditoria','Igual a fail-closed'],1,'Trade-off explícito.'),
  tarefa:{texto:'Com o antifraude <b>fora do ar</b>, garanta <b>zero transferências sem análise</b> e mostre que o tráfego continua chegando (<b>4 negadas</b>).',setup:{afFora:true,failClosed:false},restricao:c=>c.afFora,check:P=>!P.c.semAF&&(P.c.neg||0)>=4,
   dica:'O antifraude vai continuar fora. O que o requisito manda fazer quando a análise não é possível? Reinicie o palco depois.',ok:'Política alinhada ao requisito: sem análise, sem débito.'}},
 {id:'consistencia',nome:'Consistência percebida (read-your-writes)',curto:'Consistência',
  main:Q('Saldo lido da réplica com 3 s de atraso após transferir. O que o cliente vê?',['Saldo novo','Saldo antigo por alguns segundos','Erro'],1,'Replicação assíncrona → leitura atrasada.',
   {setup:{lerReplica:true,lagRep:3},rotulo:'réplica',ate:P=>(P.c.velho||0)>=2,tempo:8,resultado:P=>`${P.c.velho||0} saldo(s) velho(s).`}),
  nar:Q('Read-your-writes significa…',['Todos veem tudo na hora','Quem escreveu vê a própria escrita nas leituras seguintes','Leituras nunca falham'],1,'É garantia por sessão, mais barata que consistência forte global.'),
  devil:Q('Então leia tudo da primária, inclusive extrato de 5 anos.',['Boa ideia','Não: sobrecarrega a primária; só leituras que precisam ver a escrita recente vão para ela','Indiferente'],1,'Roteie por necessidade.'),
  explica:'Réplica assíncrona tem <b>lag</b>. Para leituras logo após escrever, use a <b>primária</b> (ou sessão “grudada”); para histórico tolerante, a réplica. Réplica síncrona elimina o lag mas soma latência em toda escrita.',
  reteste:Q('Extrato dos últimos 12 meses pode vir da réplica?',['Não, nunca','Sim, se o requisito tolera segundos de atraso','Só à noite'],1,'Requisito de frescor define a rota.'),
  tarefa:{texto:'Faça <b>6 transferências</b> com <b>nenhuma leitura de saldo velho</b>.',setup:{lerReplica:true,lagRep:3},check:P=>(P.c.ok||0)>=6&&!P.c.velho,
   dica:'Duas saídas: mudar de onde a leitura pós-escrita vem ou pagar o custo de não ter atraso. Qual custa menos? Reinicie o palco.',ok:'Leitura pós-escrita consistente; o custo escolhido ficou explícito.'}},
 {id:'tradeoffs',nome:'Síncrono × assíncrono e justificativa',curto:'Trade-offs',
  main:Q('Notificação síncrona caiu. Qual mudança isola a falha sem perder notificações?',['Tirar a notificação','Outbox + fila','Retry infinito no request','Ignorar o erro'],1,'Fila guarda as mensagens; o request não depende do push.',
   {setup:{notifSync:true,notifFora:true},rotulo:'erro após commit',ate:P=>(P.c.erro||0)>=2,tempo:8,resultado:P=>`${P.c.erro||0} erro(s) com débito feito.`}),
  nar:Q('Por que outbox e não “publicar na fila depois do commit”?',['Por estética','Porque se o processo cair entre o commit e o publish, o evento se perde; a outbox grava evento e débito na mesma transação','Porque fila é lenta'],1,'Dual write sem outbox perde ou duplica.'),
  devil:Q('Com fila, nunca mais teremos problema de notificação, certo?',['Certo','Não: agora há lag, DLQ, reentrega e consumidor que precisa deduplicar','Certo, se for Kafka'],1,'Assíncrono troca uma falha por outras que precisam de operação.'),
  explica:'Síncrono quando <b>a resposta depende</b> do resultado. Assíncrono quando o efeito <b>tolera atraso</b> e você quer isolar falhas. Justifique em ADR: o que ganha (p99, disponibilidade), o que paga (consistência eventual, fila, deduplicação).',
  reteste:Q('Validar saldo suficiente pode ser assíncrono?',['Sim','Não: o débito depende do resultado','Só para valores baixos'],1,'Faz parte da decisão síncrona.'),
  tarefa:{texto:'Notificação continua <b>fora do ar</b> e o app reenvia. Chegue a <b>8 efetivadas</b>, <b>zero erros ao cliente</b> e <b>zero duplicadas</b>.',setup:{notifSync:true,notifFora:true,idem:false},restricao:c=>c.notifFora&&c.retry,check:P=>(P.c.ok||0)>=8&&!P.c.erro&&!P.c.dup,
   dica:'Há dois problemas: o que gera erro depois do commit e o que transforma retry em débito novo.',ok:'Falha isolada pela fila e retries deduplicados: dois requisitos, dois mecanismos.'}}],

diagnostico:[
 Q('“p99 ≤ 300 ms” é…',['Funcional','Não funcional','Restrição','Não sei'],1,'',{skill:'atributos'}),
 Q('Timeout no cliente após enviar uma transferência indica que…',['Não houve débito','Houve débito','Não dá para saber sem consultar ou deduplicar','Não sei'],2,'',{skill:'requisitos'}),
 Q('Antifraude de terceiro com 200 ms é…',['Requisito','Restrição','Trade-off','Não sei'],1,'',{skill:'restricoes'}),
 Q('Leitura logo após escrever em réplica assíncrona pode…',['Ver dado velho','Falhar sempre','Ser mais lenta que a primária sempre','Não sei'],0,'',{skill:'consistencia'}),
 Q('Notificação que tolera 60 s de atraso deve ficar…',['No caminho síncrono','Fora do caminho síncrono, por fila','Desligada','Não sei'],1,'',{skill:'tradeoffs'})],

final:{pergunta:Q('Requisitos incompletos viraram este design: sem chave, tudo síncrono, fail-open, saldo da réplica. Qual a <b>primeira</b> pergunta que você faria ao PO?',['Qual banco de dados usar?','O que acontece se o antifraude ou a notificação falharem, e o que é inaceitável para o cliente?','Quantos microsserviços?','Qual cor do botão?'],1,'Política de falha e invariantes definem o design; tecnologia vem depois.',
  {setup:{idem:false,notifSync:true,notifFora:true,failClosed:false,lerReplica:true,lagRep:3,afMs:200},rotulo:'design ingênuo',tempo:4}),
 tarefa:{texto:'Prova: projetar o serviço de transferências. Requisitos revelados: <b>efeito único</b> com retry, <b>nenhuma sem análise</b> (fail-closed), <b>p99 ≤ 300 ms</b> com antifraude ≥ 200 ms, <b>saldo atualizado</b> após transferir e notificação que pode atrasar (o serviço está fora). Chegue a <b>10 efetivadas</b> com zero duplicadas, zero fora do SLO, zero erros ao cliente, zero saldo velho e as 10 últimas sem vermelho. Reinicie o palco depois de ajustar.',
  setup:{idem:false,notifSync:true,notifFora:true,failClosed:false,lerReplica:true,lagRep:3,afMs:200},
  restricao:c=>c.afMs>=200&&c.notifFora&&c.retry,
  check:P=>{const w=P.w.tx||[];return P.cfg.failClosed&&(P.c.ok||0)>=10&&!P.c.dup&&!P.c.slo&&!P.c.erro&&!P.c.velho&&!P.c.semAF&&w.length>=10&&!w.includes('fail')},
  dica:'Um requisito por decisão: chave de intenção, efeito colateral fora do caminho síncrono, política de falha do antifraude, rota da leitura pós-escrita.',ok:'Design defendido requisito a requisito: cada mecanismo existe por causa de um atributo de qualidade explícito.'}},

casos:[
 {tipo:'grupo',titulo:'Entrevista simulada (hipotética)',blocos:[{tipo:'revelar',intro:'Responda mentalmente antes de abrir.',itens:[
  {q:'Entrevistador: “Projete um serviço de transferências.” Qual sua primeira fala?',partes:[['Boa resposta','<p>“Antes de desenhar, quero fechar escopo: transferências internas ou também para outros bancos? Volume esperado? Latência alvo? O que acontece se o antifraude cair?”</p>'],['Armadilha','<p>Começar desenhando Kafka e microsserviços: mostra solução antes de entender o problema.</p>','warn']]},
  {q:'“Temos 40 milhões por dia.” Que conta você faz?',partes:[['Conta','<p>40 M ÷ 86.400 ≈ 463 TPS médio; com pico 10× ≈ 4,6 mil TPS. 1 KB por transferência ≈ 40 GB/dia ≈ 14,6 TB/ano.</p>'],['Leitura','<p>É escala que um relacional bem configurado tende a atender na escrita (validar com teste); leitura de saldo 10× maior pede réplica e cache cuidadoso.</p>','mid']]},
  {q:'“E se o cliente clicar duas vezes?”',partes:[['Resposta','<p>Idempotency-Key gerada por intenção no app; UNIQUE (cliente, chave); retry devolve o resultado guardado. TTL da chave alinhado ao tempo de retry.</p>']]},
  {q:'“Por que não microsserviços desde o início?”',partes:[['Resposta','<p>Requisitos atuais cabem num monólito modular com módulos claros (transferência, ledger, notificação). Separar quando houver motivo medido: escala diferente, time diferente, ciclo de deploy diferente. Lab de Acoplamento aprofunda.</p>','mid']]}]}]},
 {tipo:'grupo',titulo:'Três cases de complexidade crescente (hipotéticos)',blocos:[{tipo:'percurso',itens:[
  {nome:'1. Transferência interna simples',passos:[{fase:'Contexto',d:'Banco pequeno, 50 TPS no pico.'},{fase:'Decisão',d:'Monólito, um banco, notificação por outbox simples.'},{fase:'Trade-off',d:'Menos peças; escala futura exige refatorar módulos.'}],fim:'Atende com operação mínima.',risco:'Superdimensionar com cluster de mensageria sem necessidade.'},
  {nome:'2. Dia de pagamento',passos:[{fase:'Contexto',d:'Pico 10× concentrado em 2 horas.'},{fase:'Decisão',d:'Serviço stateless escalável, pool de conexões dimensionado, notificações assíncronas, rate limit por cliente.'},{fase:'Trade-off',d:'Notificação atrasa minutos no pico; aceito pelo PO.'}],fim:'p99 estável; backlog drena depois do pico.',risco:'Escalar instâncias e esquecer o limite de conexões do banco.'},
  {nome:'3. Antifraude instável + regulação',passos:[{fase:'Contexto',d:'Fornecedor cai 2× por mês; regra exige análise.'},{fase:'Decisão',d:'Fail-closed, circuit breaker, mensagem clara ao cliente, segundo fornecedor avaliado.'},{fase:'Trade-off',d:'Perda de conversão nos incidentes; custo de segundo contrato.'}],fim:'Nenhuma fraude sem análise; disponibilidade medida e negociada.',risco:'Fail-open silencioso “temporário” que vira permanente.'}]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado no contexto de design'],rows:[
  ['SLI','Indicador medido (ex.: % de requests com latência ≤ 300 ms).'],
  ['SLO','Objetivo sobre o SLI (ex.: 99,9% em 30 dias). Interno.'],
  ['SLA','Compromisso contratual com consequência (multa, crédito). Externo.'],
  ['p50 / p99','Percentis da distribuição de latência; p99 = 99% das requisições são mais rápidas.'],
  ['Throughput','Operações concluídas por unidade de tempo (TPS, req/s).'],
  ['Disponibilidade','Fração do tempo (ou das requisições) em que o sistema responde corretamente.'],
  ['Durabilidade','Probabilidade de um dado confirmado não ser perdido.'],
  ['Consistência eventual','Réplicas/consumidores convergem depois de um tempo, sem garantia de leitura imediata.'],
  ['Read-your-writes','Garantia de sessão: quem escreveu enxerga a própria escrita.'],
  ['Idempotência','Repetir a operação produz o mesmo efeito de executá-la uma vez.'],
  ['Outbox','Tabela onde o evento é gravado na mesma transação do dado; um relay publica depois.'],
  ['Fail-open / fail-closed','Comportamento quando um controle falha: deixa passar ou bloqueia.'],
  ['ADR','Architecture Decision Record: contexto, decisão, consequências, status.'],
  ['Back-of-the-envelope','Estimativa rápida com premissas explícitas e ordens de grandeza.']]},
 {tipo:'revelar',titulo:'Perguntas de aprofundamento que o entrevistador costuma fazer',intro:'Tente responder antes de abrir cada uma.',itens:[
  {q:'“E se o volume crescer 10×?”',partes:[['Como responder','<p>Refaça a conta (46 mil TPS no pico), identifique o primeiro gargalo provável (escrita na primária, conexões) e cite opções em ordem de custo: otimizar, escalar verticalmente, separar leitura, particionar por conta. Sem medir, não afirme qual quebra primeiro.</p>']]},
  {q:'“Como você sabe que o design atende o SLO?”',partes:[['Como responder','<p>SLI medido no gateway, teste de carga com perfil de pico, orçamento de latência por etapa (antifraude 200, banco 40, overhead 60) e alarme por burn rate.</p>']]},
  {q:'“Por que não 2PC entre ledger e notificação?”',partes:[['Como responder','<p>Notificação não precisa ser atômica com o débito; 2PC acopla disponibilidade dos participantes e poucos brokers suportam bem. Outbox dá atomicidade local + entrega pelo menos uma vez.</p>','mid']]},
  {q:'“O que fica fora do escopo?”',partes:[['Como responder','<p>Diga explicitamente: transferências interbancárias (Pix/TED), agendamento, limites dinâmicos, conciliação contábil. Escopo declarado evita gastar 20 minutos no lugar errado.</p>']]}]},
 {tipo:'lista',titulo:'Fontes e leitura',itens:['ISO/IEC 25010 — modelo de qualidade de produto de software (atributos de qualidade).','SEI/CMU — ATAM (Architecture Tradeoff Analysis Method) e cenários de atributos de qualidade.','Michael Nygard — “Documenting Architecture Decisions” (formato ADR), 2011.','Google SRE Book — capítulos de SLO e latência em percentis.','IETF draft “The Idempotency-Key HTTP Header Field” (httpapi WG) — estado em dez/2026: draft, não RFC; confira a versão atual.']}],
mapa:[
 {tipo:'lista',titulo:'Onde este lab se encaixa',itens:['<b>Base:</b> HTTP, banco relacional, transações locais.','<b>Este lab:</b> requisitos, atributos, restrições, trade-offs, roteiro de entrevista.','<b>Próximo:</b> Acoplamento e fronteiras de serviço (sd-acoplamento).','<b>Depois:</b> Síncrono × assíncrono, Escalabilidade, Dados.','<b>Aprofundamentos:</b> Idempotência ponta a ponta, Resiliência de APIs, SRE e SLO.']},
 {tipo:'tabela',titulo:'Conceito → mecanismo',head:['Requisito','Mecanismo no lab'],rows:[['Efeito único','Idempotency-Key'],['Sem análise, sem débito','Fail-closed'],['p99 ≤ 300 ms','Caminho síncrono mínimo'],['Saldo atualizado','Leitura pós-escrita na primária'],['Notificação tolera atraso','Outbox + fila']]}]
};
})();
