/* Tema: SRE e SLO — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const SLOS=[99,99.5,99.9,99.95,99.99];
const BASES=[0,0.01,0.05,0.1,0.2,0.5,1];
const INCS=[0,0.5,2,10,100];
const ALERTAS=['limiar 1% instantâneo','burn janela única (1h)','burn multijanela','sem alerta'];
const BLOCOS_30D=8640; // 30 dias em blocos de 5 min
const eb=c=>100-SLOS[c.slo]; // orçamento de erro em %
const media=(a,n)=>{const x=a.slice(-n);return x.length?x.reduce((s,v)=>s+v,0)/n:0};
const fx=v=>v>=100?Math.round(v):v>=10?v.toFixed(0):v.toFixed(1);

/* ---------- simulação: cada bloco = 5 min de tráfego da API de Pix fictícia ---------- */
function bloco(P){const c=P.cfg,s=P.s,e=eb(c);s.b++;
 if(!s.inc&&INCS[c.incidente]>0&&s.b>=s.nextInc){s.inc=true;s.incBeg=s.b;s.gastoInc=0;s.paged=false;s.mitigaEm=null;
  if(s.resolvidos>0){P.count('recorr');P.log('recorrencia',{b:s.b})}else P.log('incidente',{b:s.b,erro:INCS[c.incidente]})}
 const spike=c.ruido&&s.b%10===5?2:0;
 const r=Math.min(100,BASES[c.base]+(s.inc?INCS[c.incidente]:0)+spike);
 const med=c.sliUsuario?r:0; // health check do processo não vê 5xx da dependência
 s.hist.push(med);if(s.hist.length>72)s.hist.shift();
 const bS=media(s.hist,1)/e,bL=media(s.hist,12)/e,b30=media(s.hist,6)/e,b6h=media(s.hist,72)/e;
 s.bS=bS;s.bL=bL;s.b6h=b6h;
 const gasto=r/e/BLOCOS_30D*100;s.budget-=gasto;s.budgetPainel-=med/e/BLOCOS_30D*100;
 if(s.inc){s.impacto+=5;s.gastoInc+=gasto}
 const real=r/e;const k=real<=1?'ok':real<6?'mid':'fail';P.win('blk',k);
 P.path(['usr','gw','api'],k);if(s.inc)P.send('api','dep','fail');
 P.send('gw','sli',med/e>1?'mid':'ok');
 let cond=false;
 if(c.alerta===0)cond=med>1;
 else if(c.alerta===1)cond=bL>=14.4;
 else if(c.alerta===2)cond=(bL>=14.4&&bS>=14.4)||(b6h>=6&&b30>=6);
 if(cond&&!s.firing){P.count('pages');P.path(['sli','budget','alert','oncall'],'fail');
  if(!s.inc){P.count('falsos');P.log('page',{acionavel:false,b:s.b})}
  else if(!s.paged){s.paged=true;s.mitigaEm=s.b+(c.runbook?3:12);P.log('page',{acionavel:true,b:s.b})}}
 if(cond&&!s.inc)P.count('preso');
 s.firing=cond;
 if(s.inc&&!s.paged&&s.b-s.incBeg>=36){s.paged=true;P.count('cliente');s.mitigaEm=s.b+(c.runbook?3:12);P.log('detectado-por-cliente',{b:s.b});P.send('usr','gw','fail',null,{ring:true})}
 if(s.inc&&s.mitigaEm!=null&&s.b>=s.mitigaEm){s.inc=false;s.resolvidos++;s.resolvidoEm=s.b;s.ultimoGasto=s.gastoInc;s.ultimoImpacto=s.b-s.incBeg;
  P.path(['oncall','runbook','api'],'ok');
  if(c.postmortem){s.nextInc=Infinity;P.send('runbook','pm','ok');P.log('postmortem',{acao:'canary + teste de contrato do ledger'})}
  else{s.nextInc=s.b+24;P.send('runbook','pm','fail');P.log('postmortem',{acao:'nenhuma: culpado identificado'})}
  P.count('resolv');P.log('resolvido',{b:s.b,impactoMin:(s.b-s.incBeg)*5})}
 P.set('impMin',s.impacto)}

const palco={
 nodes:[
  {id:'usr',label:'Clientes',x:.1,y:.16},{id:'gw',label:'Gateway',x:.36,y:.16},{id:'api',label:'API Pix',x:.62,y:.16},{id:'dep',label:'Ledger',x:.88,y:.16},
  {id:'sli',label:'SLI',x:.36,y:.5},{id:'budget',label:'Budget',x:.62,y:.5},{id:'alert',label:'Alerta',x:.88,y:.5},
  {id:'pm',label:'Postmortem',x:.1,y:.84},{id:'runbook',label:'Runbook',x:.36,y:.84},{id:'oncall',label:'Plantão',x:.88,y:.84}],
 edges:[{from:'usr',to:'gw'},{from:'gw',to:'api'},{from:'api',to:'dep'},{from:'gw',to:'sli'},{from:'sli',to:'budget'},{from:'budget',to:'alert'},
  {from:'alert',to:'oncall'},{from:'oncall',to:'runbook'},{from:'runbook',to:'api',bend:.18,dash:true},{from:'runbook',to:'pm'}],
 defaults:{slo:2,base:2,incidente:2,alerta:2,ruido:false,sliUsuario:true,runbook:true,postmortem:true,gasto0:0},
 controls:[
  {type:'range',key:'slo',label:'SLO (30 dias)',min:0,max:4,fmt:v=>SLOS[v]+'%'},
  {type:'range',key:'base',label:'Erro de fundo',min:0,max:6,fmt:v=>BASES[v]+'%'},
  {type:'range',key:'incidente',label:'Incidente (erro extra)',min:0,max:4,fmt:v=>v?INCS[v]+'%':'nenhum'},
  {type:'range',key:'alerta',label:'Estratégia de alerta',min:0,max:3,fmt:v=>ALERTAS[v]},
  {type:'toggle',key:'sliUsuario',label:'SLI',onTxt:'visão do usuário (gateway)',offTxt:'health check do processo'},
  {type:'toggle',key:'ruido',label:'Picos curtos de erro'},
  {type:'toggle',key:'runbook',label:'Runbook',onTxt:'testado',offTxt:'inexistente'},
  {type:'toggle',key:'postmortem',label:'Postmortem',onTxt:'sem culpa + ação',offTxt:'caça ao culpado'}],
 presets:[
  {label:'Saudável',cfg:{incidente:0}},
  {label:'SLI errado',cfg:{sliUsuario:false}},
  {label:'Alerta barulhento',cfg:{alerta:0,ruido:true}},
  {label:'Queda total sem runbook',cfg:{incidente:4,runbook:false}},
  {label:'Incidente que volta',cfg:{postmortem:false}},
  {label:'SLO ambicioso demais',cfg:{slo:4,incidente:0}}],
 counters:[
  {key:'bud',label:'Budget restante',get:P=>fx(Math.max(-999,P.s.budget))+'%'+(P.cfg.sliUsuario?'':' · painel '+fx(P.s.budgetPainel)+'%'),dep:['impMin'],tone:'mid'},
  {key:'burnC',label:'Burn 1h · 5m',get:P=>fx(P.s.bL||0)+'× · '+fx(P.s.bS||0)+'×',dep:['impMin']},
  {key:'pages',label:'Pages'},
  {key:'falsos',label:'Pages não acionáveis',tone:'fail'},
  {key:'impMin',label:'Min. de impacto',tone:'fail'},
  {key:'recorr',label:'Recorrências',tone:'fail'}],
 windows:[{key:'blk',label:'Últimos blocos de 5 min',size:12}],
 legend:[['ok','dentro do SLO (burn ≤ 1)'],['mid','queimando budget (1–6×)'],['fail','queima rápida (≥ 6×) ou page'],['mute','sem sinal']],
 configNome:'slo.yaml + regras de alerta (simulação)',
 init(P){const c=P.cfg;return {b:0,hist:[],inc:false,nextInc:6,incBeg:0,paged:false,mitigaEm:null,firing:false,resolvidos:0,resolvidoEm:null,
  budget:100-(c.gasto0||0),budgetPainel:100-(c.gasto0||0),impacto:0,gastoInc:0,ultimoGasto:0,ultimoImpacto:0,bS:0,bL:0,b6h:0}},
 tick(P){P.every('blk',.5,()=>bloco(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('usr',{st:s.inc?'alert':'idle',sub:'bloco '+s.b});
  P.node('gw',{st:c.sliUsuario?'on':'off',sub:c.sliUsuario?'mede 5xx':'não mede'});
  P.node('api',{st:s.inc?'alert':'on',sub:s.inc?'+'+INCS[c.incidente]+'% erro':'ok'});
  P.node('dep',{st:s.inc?'alert':'idle',sub:s.inc?'degradado':'ok'});
  P.node('sli',{st:c.sliUsuario?'on':'mid',sub:c.sliUsuario?'req boas/total':'processo up'});
  P.node('budget',{st:s.budget<=0?'alert':s.budget<50?'mid':'on',sub:s.budget<=0?'congela deploy':fx(s.budget)+'% resta'});
  P.node('alert',{st:c.alerta===3?'off':s.firing?'alert':'on',sub:['limiar','1 janela','multijanela','nenhum'][c.alerta]});
  P.node('oncall',{st:s.inc&&s.paged?'alert':'idle',sub:(P.c.pages||0)+' pages'});
  P.node('runbook',{st:c.runbook?'on':'off',sub:c.runbook?'~15 min':'~60 min'});
  P.node('pm',{st:c.postmortem?'on':'mid',sub:c.postmortem?'ação corretiva':'culpado'})},
 configText(c){const e=eb(c);return [
  '# slo.yaml — API de Pix fictícia (simulação didática)',
  'sli:',
  '  tipo: '+(c.sliUsuario?'disponibilidade   # req não-5xx / req válidas, medido no gateway':'uptime_processo   # health check: não vê erro da dependência'),
  'slo:',
  '  objetivo: '+SLOS[c.slo]+'%        # janela móvel de 30 dias',
  '  orcamento_erro: '+e.toFixed(2)+'%  # = 100% - SLO  (~'+Math.round(e/100*30*24*60)+' min de indisponibilidade total)',
  'sla_externo: 99.5%      # contrato (fictício), mais frouxo que o SLO',
  'alertas:  # '+ALERTAS[c.alerta],
  ...(c.alerta===2?['  - page: burn(1h) > 14.4 e burn(5m) > 14.4    # 2% do budget em 1h',
   '  - page: burn(6h) > 6   e burn(30m) > 6      # 5% do budget em 6h',
   '  # (produção) ticket: burn(3d) > 1 e burn(6h) > 1']:c.alerta===1?['  - page: burn(1h) > 14.4                    # sem janela curta']:c.alerta===0?['  - page: taxa_erro(agora) > 1%              # sem relação com o SLO']:['  []']),
  'resposta:',
  '  runbook: '+(c.runbook?'docs/runbooks/pix-ledger.md   # mitigação ~15 min':'null              # diagnóstico do zero ~60 min'),
  '  postmortem: '+(c.postmortem?'sem-culpa + action items com dono e prazo':'apontar responsável'),
  '# cenário',
  'erro_de_fundo: '+BASES[c.base]+'%',
  'incidente_erro_extra: '+(c.incidente?INCS[c.incidente]+'%  # começa no bloco 6':'nenhum'),
  'picos_curtos: '+c.ruido].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Bloco <b>${s.b}</b> (${s.b*5} min simulados). Budget real restante: <b>${fx(s.budget)}%</b> do mês.`);
  if(!c.sliUsuario)t.push(`O painel mostra <b>${fx(s.budgetPainel)}%</b>: o SLI de health check não enxerga os erros que o cliente vê.`);
  t.push(`Burn rate 1h = <b>${fx(s.bL)}×</b>; a 1× o budget acaba exatamente em 30 dias.`);
  if(s.inc)t.push(`Incidente em curso há <b>${(s.b-s.incBeg)*5} min</b>${s.paged?', plantão acionado':', <b>ninguém foi acionado</b>'}.`);
  if(s.resolvidos)t.push(`Último incidente: ${s.ultimoImpacto*5} min de impacto, ${fx(s.ultimoGasto)}% do budget.`);
  if(P.c.falsos)t.push(`<b>${P.c.falsos}</b> page(s) sem incidente real: isso treina o plantão a ignorar alertas.`);
  if(P.c.cliente)t.push('O incidente foi descoberto por reclamação de cliente, não pelo alerta.');
  if(P.c.recorr)t.push(`O mesmo incidente voltou <b>${P.c.recorr}</b> vez(es): o postmortem não gerou ação sistêmica.`);
  if(s.budget<=0)t.push('Budget esgotado: pela política de error budget, deploys de feature ficam congelados.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const dossie=(itens,matriz,adr)=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'acordeao',intro:'Domínio fictício: API de Pix de um banco fictício. Números são premissas didáticas com conta visível, não benchmark.',itens},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:matriz[0],rows:matriz.slice(1)},
 {tipo:'html',titulo:'Decision Record (ADR curto)',html:adr}]});

window.TEMA={
id:'sre-slo',titulo:'SRE e SLO: error budget, alertas e incidentes',curto:'SRE e SLO',alvo:4,
premissa:'Nível assumido: intermediário (você já conhece métricas e logs do lab de Observabilidade). Domínio: API de Pix de um banco fictício. Tempo simulado em blocos de 5 min; os números do palco são didáticos. RTO/RPO, backup e failover regional ficam no lab de tolerância a falhas (sd-tolerancia-falhas).',
palco,
inicio:{titulo:'Confiabilidade é uma decisão de produto, medida do lado do cliente',
 lead:'SRE transforma “o sistema precisa ser estável” em números negociáveis: um SLI que mede o que o cliente sente, um SLO que diz quanto de falha é aceitável e um error budget que decide quando acelerar e quando frear. Alerta bom acorda alguém só quando o budget está em risco; incidente bom termina com um postmortem que muda o sistema, não com um culpado.',
 pontos:[['Por que existe','100% de confiabilidade é caro, lento e impossível: cada 9 a mais multiplica custo e trava mudanças. O SLO torna explícito quanto erro o negócio aceita.'],
  ['Que problema resolve','Alerta por CPU e por “qualquer erro” gera fadiga; health check verde com cliente recebendo 500 gera surpresa. SLI + burn rate alinham alerta a impacto real.'],
  ['Onde se usa','Serviços com usuários e metas explícitas: APIs de pagamento, autenticação, mensageria. Times de plataforma usam SLO para priorizar trabalho de confiabilidade.'],
  ['O que você vai treinar','Escolher SLI, calcular budget e burn rate, desenhar alerta multijanela, reduzir MTTR com runbook e fechar o ciclo com postmortem sem culpa.']]},
labIntro:'Cada token é um bloco de 5 min de tráfego. Mude o SLO, a estratégia de alerta e o SLI e observe budget, burn rate, pages e minutos de impacto. Use “Reiniciar palco” para começar um novo mês simulado.',

context:[
 {titulo:'O painel está verde e o cliente reclama',cfg:{sliUsuario:false,alerta:3},texto:'A equipe monitora o health check do processo: está “up”. O Ledger degradou e 2% dos Pix voltam 5xx. Ninguém é acionado; depois de 3 horas, chega a reclamação.',olhe:'o budget real caindo enquanto o “painel” continua em 100%.',foco:['gw','sli']},
 {titulo:'SLI do lado do usuário',cfg:{sliUsuario:true,alerta:3},texto:'Medir no gateway, como req não-5xx / req válidas, faz o SLI enxergar o que o cliente sente. Mas sem alerta ligado ao SLO, o número só é visto quando alguém olha o painel.',olhe:'o burn rate subindo para ~20× no contador.',foco:['sli','budget']},
 {titulo:'Alerta por limiar: barulho',cfg:{alerta:0,ruido:true,incidente:0},texto:'Regra “erro > 1% agora” dispara em todo pico curto de 5 min, mesmo quando o budget nem se mexe. O plantão aprende a ignorar o pager.',olhe:'pages não acionáveis subindo a cada 10 blocos.',foco:['alert','oncall']},
 {titulo:'Burn rate multijanela',cfg:{alerta:2,ruido:true},texto:'Page só quando a queima na última hora é ≥ 14,4× (2% do budget mensal em 1h) e a janela de 5 min confirma que ainda está acontecendo. Picos isolados não acordam ninguém; o incidente real sim.',olhe:'zero pages falsos e um page real quando o incidente começa.',foco:['budget','alert']},
 {titulo:'Runbook encurta o incidente',cfg:{incidente:3,runbook:false},texto:'Sem runbook, o plantonista investiga do zero: ~60 min até mitigar. Com runbook testado (rollback, desligar flag, failover para dependência secundária), ~15 min.',olhe:'minutos de impacto; depois ligue o runbook e reinicie.',foco:['oncall','runbook']},
 {titulo:'Postmortem que muda o sistema',cfg:{postmortem:false},texto:'Apontar culpado não remove a causa: o mesmo defeito volta. Postmortem sem culpa pergunta “que condição permitiu isto?” e gera ação com dono e prazo.',olhe:'o contador de recorrências; depois ligue “sem culpa + ação”.',foco:['pm']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['SLI, SLO e SLA','<p><b>SLI</b> (indicador) é uma razão medida: eventos bons / eventos válidos. Ex.: Pix respondidos sem 5xx em até 2 s / Pix válidos.</p><p><b>SLO</b> (objetivo) é a meta para o SLI numa janela: 99,9% em 30 dias móveis.</p><p><b>SLA</b> (acordo) é contrato com consequência (crédito, multa). Deve ser mais frouxo que o SLO, para você reagir antes de pagar.</p>'],
  ['Error budget','<p>Budget = 100% − SLO. Com 99,9% em 30 dias, o budget é 0,1% das requisições, ou ~43 min de indisponibilidade total. É uma moeda: deploy arriscado, experimento e manutenção gastam budget; incidente também.</p><p class="muted">Política típica (SRE Workbook): budget esgotado → congela releases de feature, exceto correções de segurança e confiabilidade, até voltar ao SLO.</p>'],
  ['Burn rate','<p>Burn = taxa de erro observada / budget. Burn 1 gasta o budget exatamente na janela (30 dias). Burn 14,4 gasta 2% do budget mensal em 1 hora (14,4 × 1h / 720h = 2%).</p><p>Conta: com SLO 99,9% e 2% de erro, burn = 2 / 0,1 = 20× → o budget inteiro acabaria em 36 horas.</p>'],
  ['Por que multijanela','<p>Janela longa (1h) dá significância: picos de 5 min não disparam. Janela curta (5 min, 1/12 da longa) dá rapidez de reset: quando o incidente acaba, o alerta para em minutos, não em 1 hora.</p><p class="muted">Configuração do SRE Workbook (cap. “Alerting on SLOs”): page em 14,4× (1h/5m) e 6× (6h/30m); ticket em 1× (3d/6h).</p>'],
  ['Resposta a incidente','<p>Papéis do Incident Command (SRE Book, cap. 14): <b>Incident Commander</b> coordena, <b>Ops</b> mitiga, <b>Comunicação</b> informa clientes e áreas. Prioridade é <b>mitigar</b> (rollback, desligar flag, drenar região) antes de achar a causa raiz.</p>'],
  ['Postmortem sem culpa','<p>Documento com linha do tempo, impacto (minutos e % de budget), causas contribuintes, o que funcionou, o que não funcionou e action items com dono e prazo. “Sem culpa” não é “sem responsabilidade”: assume que pessoas agiram razoavelmente com a informação que tinham, e corrige o sistema que permitiu o erro.</p>'],
  ['Fora deste lab','<p>RTO/RPO, backup/restore, failover regional e testes de DR ficam no lab <b>sd-tolerancia-falhas</b>; aqui eles aparecem só como itens de runbook. Logs, métricas, traces e golden signals estão no lab de <b>Observabilidade</b>.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Alerta por limiar de causa (CPU, erro > X% agora)','Sistema pequeno, sem SLO acordado, como sinal de dashboard ou ticket','Como page para plantão: não mede impacto e dispara em picos','Simples de criar; alta taxa de alertas não acionáveis'],
   ['Burn rate janela única (1h)','Primeiro passo de alerta por SLO, volume baixo de picos','Quando o reset lento (até 1h após mitigar) confunde o plantão','Significância boa; alerta continua tocando depois de resolvido'],
   ['Burn rate multijanela e multiqueima','Serviço com SLO e plantão; precisa de page rápido em queda grave e ticket em degradação lenta','Tráfego muito baixo (poucas req/hora: uma falha vira 5% de erro)','Precisão e reset rápido; mais regras e recording rules para manter'],
   ['Não definir SLO (só uptime)','Protótipo interno sem usuário dependente','Qualquer serviço que outro time ou cliente consome','Nenhum custo de medição; nenhuma régua para priorizar confiabilidade']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['SLI medido no lugar errado','<p>Health check ou métrica de processo mostra 100% enquanto a dependência devolve erro. Detecção: comparar SLI do servidor com o do gateway ou de sondas sintéticas. Recuperação: medir onde o cliente sente (load balancer, gateway, cliente).</p>'],
   ['Tráfego baixo','<p>Com 50 req/h, uma falha = 2% de erro → burn 20× e page. Mitigações: sondas sintéticas para gerar volume, agregar serviços pequenos, exigir número mínimo de falhas.</p>'],
   ['SLO ambicioso demais','<p>SLO acima do que a dependência mais fraca entrega vira budget sempre negativo: o time para de olhar. Um serviço não pode ser mais confiável que uma dependência síncrona crítica sem redundância.</p>'],
   ['Custo operacional','<p>Recording rules por janela, revisão trimestral do SLO, runbooks testados (game days) e tempo de engenharia reservado para action items. Sem esse tempo, SLO vira só um painel.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'API de Pix fictícia, 20 mil req/min, plantão 24×7, SLO 99,9%. Picos de 5 min acontecem várias vezes por dia.',itens:[
   ['Page quando erro > 1% em 1 min','Inadequada','Dispara em todos os picos sem consumo relevante de budget: fadiga de alerta.'],
   ['Page em burn 14,4× (1h) e 14,4× (5m), mais 6× (6h/30m)','Adequada','Detecta queda grave em minutos, degradação moderada em horas, e reseta rápido.'],
   ['Page em health check do pod','Inadequada','Mede o processo, não a experiência: falha de dependência passa despercebida.'],
   ['Ticket em burn 1× (3d/6h)','Adequada','Degradação lenta não precisa acordar ninguém, mas precisa de dono.']]}]},
 dossie([
  ['Problem Statement','<p>Detectar e mitigar falhas da API de Pix antes que clientes percebam em escala, sem acordar o plantão à toa.</p>'],
  ['Requirements','<p><b>Funcionais:</b> medir SLI de disponibilidade e latência; alertar por consumo de budget; registrar incidentes. <b>Não funcionais:</b> page em ≤ 5 min para queda total; ≤ 1 page não acionável por semana; reset do alerta ≤ 10 min após mitigação.</p>'],
  ['Constraints','<p>Métricas Prometheus com resolução de 30 s; plantão de 1 pessoa por turno; SLA externo fictício de 99,5%.</p>'],
  ['Capacity Estimation','<p>Premissa: 20 mil req/min. Mês = 43.200 min → 864 milhões req. Budget 0,1% → <b>864 mil req com erro</b> por mês. Queda total consome 20 mil/min → budget dura <b>43,2 min</b>. Burn 14,4 em 1h gasta 2%: 17.280 req ruins.</p>'],
  ['Architecture','<p>Gateway exporta contadores <code>http_requests_total{code}</code>; recording rules calculam taxa de erro por janela (5m, 30m, 1h, 6h); Alertmanager roteia page/ticket; runbook linkado na anotação do alerta.</p>'],
  ['Communication','<p>Coleta assíncrona (scrape); page é síncrono para humano (pager); comunicação ao cliente por status page, assíncrona.</p>'],
  ['Data Strategy','<p>Séries com baixa cardinalidade (rota, código, sem ID de cliente); retenção ≥ 30 dias para a janela do SLO; postmortems versionados no repositório.</p>'],
  ['Failure Analysis','<p>Prometheus cai → sem alerta: alerta “deadman” (watchdog) que dispara se o pipeline de alertas parar. Gateway cai → SLI some: sonda sintética externa.</p>'],
  ['Scalability','<p>Recording rules reduzem custo de consulta; SLOs por jornada (enviar Pix, consultar saldo), não por microsserviço.</p>'],
  ['Security','<p>Runbooks sem segredos; ações de mitigação com permissão mínima e auditadas; postmortem sem dados pessoais.</p>']],
  [['Opção','Detecção de queda total','Pages falsos','Reset','Custo'],['Limiar instantâneo','~1 min','Alto','Imediato','Baixo'],['Janela única 1h','~3 min','Baixo','Até 1h','Baixo'],['Multijanela','~3 min','Baixo','~5 min','Médio']],
  '<p><b>Contexto:</b> pages falsos e incidente descoberto por cliente. <b>Decisão:</b> SLI no gateway, SLO 99,9%/30d, alerta multijanela 14,4×/6×, runbook obrigatório por alerta. <b>Consequências:</b> mais regras para manter; revisão do SLO a cada trimestre. <b>Alternativa rejeitada:</b> limiar de erro instantâneo (fadiga).</p>'),
 {tipo:'tabela',titulo:'Quanto “custa” cada nove (janela de 30 dias)',head:['SLO','Budget','Indisponibilidade total equivalente','Queda total esgota em'],rows:[
  ['99%','1%','7 h 12 min','7 h 12 min (burn 100×)'],
  ['99,5%','0,5%','3 h 36 min','3 h 36 min (burn 200×)'],
  ['99,9%','0,1%','43 min 12 s','43 min (burn 1.000×)'],
  ['99,95%','0,05%','21 min 36 s','21 min (burn 2.000×)'],
  ['99,99%','0,01%','4 min 19 s','4 min (burn 10.000×)']],
  nota:'Conta: 30 dias = 43.200 min; budget × 43.200. Com 99,99%, um único deploy ruim de 5 min sem canary já estoura o mês: por isso SLO alto exige rollout gradual e rollback automático.'},
 {tipo:'tabela',titulo:'Catálogo de SLIs por tipo de serviço',head:['Serviço','SLI típico','Onde medir'],rows:[
  ['API síncrona (Pix, saldo)','Disponibilidade (não-5xx/válidas) e latência (fração < limite)','Gateway / load balancer'],
  ['Consumidor de fila','Frescor: fração de mensagens processadas em até N s após publicadas','Timestamp na mensagem vs. commit'],
  ['Batch (fechamento diário)','Fração de execuções concluídas no prazo e corretas','Resultado do job + reconciliação'],
  ['Armazenamento','Durabilidade e corretude (leituras que retornam o último dado gravado)','Sondas de escrita/leitura']],
  nota:'Latência como SLI usa fração abaixo de um limite (ex.: 99% < 800 ms), não média. Percentis e tail latency são aprofundados no lab de Performance Engineering.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['SLO × SLA','SLO é meta interna para decidir; SLA é contrato com multa. SLA mais frouxo que SLO.'],
  ['Disponibilidade × uptime','Uptime é o processo de pé; disponibilidade é a fração de requisições bem atendidas.'],
  ['Burn rate × taxa de erro','Taxa de erro é absoluta (2%); burn é relativa ao budget (2% / 0,1% = 20×).'],
  ['MTTR × MTTD','MTTD: tempo até detectar. MTTR: até restaurar. Runbook reduz o segundo; bom alerta, o primeiro.'],
  ['Sem culpa × sem responsabilidade','Ninguém é punido pelo erro; o time é responsável pelos action items.']]}],

passosCfg:{incidente:0},
passos:[
 {titulo:'Do SLI ao page',intro:'O caminho de uma métrica até acordar alguém.',passos:[
  {t:'Requisição chega ao gateway',d:'Cada resposta incrementa <code>http_requests_total{code="2xx|5xx"}</code>. O gateway enxerga o que o cliente recebe, inclusive erro da dependência.',foco:['usr','gw'],caminho:['usr','gw','api']},
  {t:'SLI por janela',d:'Recording rule calcula a razão de erro em 5m, 30m, 1h e 6h.',foco:['sli'],caminho:['gw','sli'],code:'- record: pix:erro_ratio:rate1h\n  expr: sum(rate(http_requests_total{job="pix",code=~"5.."}[1h]))\n      / sum(rate(http_requests_total{job="pix"}[1h]))'},
  {t:'Burn rate',d:'Divide pela fração de budget (1 − 0,999). 2% de erro → 20×.',foco:['budget'],caminho:['sli','budget']},
  {t:'Regra multijanela',d:'Page quando as duas janelas passam do limiar. A curta garante que ainda está acontecendo.',foco:['alert'],caminho:['budget','alert'],tipo:'mid',code:'- alert: PixErrorBudgetBurnRapido\n  expr: pix:erro_ratio:rate1h > (14.4 * 0.001)\n    and pix:erro_ratio:rate5m > (14.4 * 0.001)\n  labels: {severity: page}\n  annotations:\n    runbook_url: docs/runbooks/pix-ledger.md'},
  {t:'Plantão recebe page acionável',d:'O alerta diz o que está em risco (budget), quanto (burn) e onde está o runbook.',foco:['oncall'],caminho:['alert','oncall'],tipo:'fail'}]},
 {titulo:'Do page ao postmortem',passos:[
  {t:'Declarar incidente',d:'Uma pessoa assume como Incident Commander; abre canal e status page. Severidade definida por impacto, não por ansiedade.',foco:['oncall']},
  {t:'Mitigar primeiro',d:'Runbook: 1) houve deploy nos últimos 60 min? rollback; 2) dependência degradada? desligar feature flag que a usa; 3) ainda falhando? escalar. Causa raiz depois.',foco:['runbook','api'],caminho:['oncall','runbook','api'],code:'# runbooks/pix-ledger.md (trecho fictício)\n1. Verificar deploys recentes: kubectl rollout history deploy/pix-api\n2. Se houver: kubectl rollout undo deploy/pix-api\n3. Ledger lento? desligar flag pix.consulta-limite-online\n4. Erro > 14,4× após 10 min? escalar para time do Ledger'},
  {t:'Confirmar recuperação',d:'Burn 5m volta abaixo de 1 e o alerta reseta. Contabilizar impacto: minutos e % do budget.',foco:['budget','sli'],estado:['burn 5m = 100×','burn 5m = 0,5×']},
  {t:'Postmortem sem culpa',d:'Linha do tempo, causas contribuintes, action items com dono e prazo. Ex.: “deploy do Ledger sem canary” → adotar canary com análise de SLI.',foco:['pm'],caminho:['runbook','pm']},
  {t:'Budget decide o ritmo',d:'Se o incidente esgotou o budget, a política congela features e prioriza confiabilidade até o SLO voltar.',foco:['budget']}]},
 {titulo:'Política de error budget',intro:'Acordada antes do incidente, assinada por produto e engenharia.',passos:[
  {t:'Budget saudável (> 50%)',d:'Deploys normais, experimentos permitidos. Budget sobrando também é sinal: talvez o SLO esteja frouxo ou o time esteja lento demais.',foco:['budget']},
  {t:'Budget em risco (< 25%)',d:'Releases só com canary e análise automática de SLI; revisão de riscos das próximas mudanças.',foco:['budget','alert'],tipo:'mid'},
  {t:'Budget esgotado (≤ 0)',d:'Congela features, exceto P0 e segurança. Engenharia prioriza action items de confiabilidade até o burn de 30 dias voltar abaixo de 1.',foco:['budget'],tipo:'fail',code:'# error-budget-policy.md (trecho fictício)\nse budget_30d <= 0:\n  releases: apenas correções P0/segurança\n  prioridade: action items de postmortem\n  saída: burn_30d < 1 por 7 dias seguidos\nescalonamento: desacordo vai ao CTO (decisão registrada)'},
  {t:'Um incidente gastou > 20% sozinho',d:'Postmortem obrigatório com ao menos um action item P0, independentemente do budget restante.',foco:['pm'],caminho:['runbook','pm']}]}],

cenarios:[
 Q('SLI de health check, incidente de 2% no Ledger. O que acontece?',['Page em minutos','Ninguém é acionado até o cliente reclamar','Page só se a CPU subir','O budget do painel cai junto'],1,
  'O processo está de pé; o health check não vê os 5xx que vêm da dependência. O budget real cai, o painel não. Detecção por cliente após 3h simuladas.',
  {titulo:'Painel verde, cliente vermelho',situacao:'SLI medido por health check; Ledger devolvendo 2% de erro.',skill:'sli',setup:{sliUsuario:false},rotulo:'SLI de processo',
   ate:P=>(P.c.cliente||0)>=1,tempo:22,resultado:P=>`Detectado por ${P.c.cliente?'cliente':'alerta'} após ${P.s.impacto} min; budget real ${fx(P.s.budget)}%, painel ${fx(P.s.budgetPainel)}%.`,
   erros:['Achar que readiness/liveness mede experiência do usuário.','Medir SLI só no servidor, depois do ponto onde a falha acontece.']}),
 Q('Alerta por limiar (erro > 1%) com picos curtos de 2% a cada 50 min. Quantos pages sem incidente em 1h?',['Nenhum','Um ou mais','Só se o budget acabar'],1,
  'Cada pico de 5 min ultrapassa o limiar e gera page, embora consuma ~0,2% do budget. É assim que nasce a fadiga de alerta.',
  {titulo:'Alerta barulhento',situacao:'Sem incidente; picos de 2% por 5 min a cada 10 blocos.',skill:'alertas',setup:{alerta:0,ruido:true,incidente:0},rotulo:'limiar instantâneo',
   ate:P=>(P.c.falsos||0)>=2,tempo:14,resultado:P=>`${P.c.falsos||0} page(s) não acionáveis; budget restante ${fx(P.s.budget)}%.`,
   erros:['Subir o limiar até parar de tocar (e perder a queda real).','Silenciar o alerta em vez de mudar o critério.']}),
 Q('Mesma situação, agora burn rate multijanela. Pages?',['Os mesmos','Nenhum, porque a janela de 1h dilui o pico','Mais pages, porque a janela de 5m é sensível'],1,
  'Pico de 5 min a 2%: burn 5m = 20×, mas burn 1h ≈ 2×. A regra exige as duas acima de 14,4×.',
  {titulo:'Picos com multijanela',situacao:'Mesmos picos, alerta por burn rate com janela longa e curta.',skill:'alertas',antes:{alerta:0,ruido:true,incidente:0},setup:{alerta:2,ruido:true,incidente:0},rotulo:'multijanela',
   ate:P=>P.s.b>=24,tempo:14,resultado:P=>`${P.c.pages||0} page(s) em ${P.s.b*5} min; burn 1h atual ${fx(P.s.bL)}×.`,
   erros:['Achar que a janela curta sozinha decide.','Esquecer que tráfego muito baixo quebra essa conta.']}),
 Q('Janela única de 1h detecta o incidente de 2%. Depois que o runbook mitiga, o que acontece com o alerta?',['Para no mesmo minuto','Continua disparando por um tempo','Dispara de novo como novo incidente'],1,
  'A média de 1h ainda contém os blocos ruins: o alerta segue “firing” sem incidente. A janela curta da multijanela resolve isso.',
  {titulo:'Reset lento',situacao:'Alerta só com janela de 1h, incidente de 10%.',skill:'alertas',setup:{alerta:1,incidente:3},rotulo:'janela única',
   ate:P=>P.s.resolvidos>=1&&P.s.b>=P.s.resolvidoEm+6,tempo:14,resultado:P=>`Alerta tocou ${P.c.preso||0} bloco(s) (×5 min) depois de resolvido.`,
   erros:['Fechar o incidente olhando só o alerta.','Achar que alerta tocando = incidente em curso.']}),
 Q('Queda total (100% de erro) e sem runbook. Quanto do budget mensal de 99,9% vai embora?',['Uns 2%','Mais do que o mês inteiro','Nada, se o alerta for rápido'],1,
  'Queda total = burn 1000×: cada 5 min gasta ~11,6% do budget. Detectar em 5 min e mitigar em 60 gasta bem mais de 100%.',
  {titulo:'Queda total sem runbook',situacao:'API fora do ar; plantão sem runbook.',skill:'resposta',setup:{incidente:4,runbook:false},rotulo:'queda total',
   ate:P=>P.s.resolvidos>=1,tempo:14,resultado:P=>`Impacto ${P.s.ultimoImpacto*5} min; budget restante ${fx(P.s.budget)}%.`,
   erros:['Investigar causa raiz antes de mitigar.','Achar que um bom alerta compensa mitigação lenta.']}),
 Q('Postmortem aponta culpado e não gera ação. O que o palco mostra 2 horas depois?',['Nada: o culpado foi treinado','O mesmo incidente volta','O budget se recupera sozinho'],1,
  'A condição sistêmica (deploy sem canary, falta de teste de contrato) continua lá. O incidente recorre.',
  {titulo:'Incidente que volta',situacao:'Postmortem com caça ao culpado.',skill:'postmortem',setup:{postmortem:false},rotulo:'caça ao culpado',
   ate:P=>(P.c.recorr||0)>=1,tempo:26,resultado:P=>`${P.c.recorr||0} recorrência(s) após ${P.s.b*5} min.`,
   erros:['Confundir sem culpa com sem consequência.','Action item sem dono e prazo.']}),
 Q('SLO 99,99% com 0,05% de erro de fundo e nenhum incidente. Como fica o burn rate?',['Abaixo de 1','Cerca de 5×: o serviço “viola” o SLO o tempo todo','Zero'],1,
  'Budget de 0,01%; erro normal 0,05% → burn 5×. O SLO não reflete a realidade nem a dependência mais fraca: vira ruído.',
  {titulo:'SLO ambicioso demais',situacao:'Sem incidente, SLO 99,99%.',skill:'budget',setup:{slo:4,incidente:0},rotulo:'SLO 99,99%',
   ate:P=>P.s.b>=14,tempo:10,resultado:P=>`Burn 1h ${fx(P.s.bL)}×; budget restante ${fx(P.s.budget)}% em ${P.s.b*5} min.`,
   erros:['Escolher SLO por desejo e não pelo histórico e pela dependência.','Achar que mais noves é sempre melhor.']})],

skills:[
 {id:'sli',nome:'Escolher o SLI certo',curto:'SLI',
  main:Q('Ledger com 2% de erro; SLI por health check. O que o painel de budget mostra?',['Queda igual à real','100%: o health check não vê o erro','Zero'],1,'O processo está de pé; o erro vem da dependência e só aparece na resposta ao cliente.',
   {setup:{sliUsuario:false},rotulo:'SLI de processo',ate:P=>P.s.b>=20,tempo:10,resultado:P=>`Real ${fx(P.s.budget)}% · painel ${fx(P.s.budgetPainel)}%.`}),
  nar:Q('Onde medir disponibilidade de uma API para o SLI?',['Dentro do processo','O mais perto possível do cliente: gateway, load balancer ou sonda','No banco'],1,'Quanto mais perto do cliente, mais falhas o SLI enxerga.'),
  devil:Q('Medir no gateway inclui erros de cliente (4xx). Melhor medir no processo, que é “culpa nossa”, certo?',['Certo','Não: exclua 4xx do numerador de ruins, mas meça no gateway; o processo não vê dependência nem rede','Tanto faz'],1,'Eventos válidos excluem erro do cliente; o ponto de medição continua perto do cliente.'),
  explica:'SLI = eventos bons / eventos válidos, medido onde o cliente sente. Disponibilidade: não-5xx / requisições válidas (4xx de validação não contam como ruins). Latência: fração abaixo de um limite (ex.: p/ 2 s). Health check e CPU são sinais de <b>causa</b>, não de experiência.',
  reteste:Q('Qual SLI é melhor para “consultar saldo”?',['CPU < 70%','Fração de consultas sem 5xx e em até 800 ms, medida no gateway','Pods prontos'],1,'Mede o que o cliente percebe.'),
  tarefa:{texto:'Ledger degradado (2% de erro). Faça o incidente ser <b>resolvido gastando no máximo 5% do budget</b>.',setup:{sliUsuario:false},
   check:P=>P.s.resolvidos>=1&&P.s.ultimoGasto<=5,dica:'Quem não vê o erro não acorda ninguém. Mude o que está sendo medido e reinicie o palco.',ok:'Com o SLI no gateway, o burn de 20× vira page em ~45 min e o runbook mitiga: o budget sobrevive.'}},
 {id:'budget',nome:'SLO, budget e burn rate',curto:'Budget',
  main:Q('SLO 99,9% e incidente de 10% de erro. Qual o burn rate?',['10×','100×','1.000×'],1,'Burn = 10% / 0,1% = 100×. A 100×, o budget mensal acaba em 7,2 horas.',
   {setup:{incidente:3,alerta:3},rotulo:'10% de erro',ate:P=>P.s.b>=12,tempo:8,resultado:P=>`Burn 5m: ${fx(P.s.bS)}×.`}),
  nar:Q('Burn rate 1 significa…',['Nenhum erro','Budget acaba exatamente no fim da janela de 30 dias','Budget acaba em 1 dia'],1,'1× é o ritmo sustentável.'),
  devil:Q('Se sobrou 80% do budget no fim do mês, o time foi excelente e deve buscar 99,99%. Concorda?',['Sim','Não necessariamente: budget sobrando pode ser gasto em mais velocidade de entrega; subir SLO só se o cliente precisar','Sim, e reduzir o SLA'],1,'SLO segue a necessidade do cliente, não o orgulho do time.'),
  explica:'Budget = 100% − SLO. Burn = erro observado / budget. Tempo até esgotar = janela / burn. 14,4× por 1h = 2% do budget mensal. SLO precisa ser alcançável com a dependência mais fraca e mais estrito que o SLA.',
  reteste:Q('SLO 99,5%, erro 1%. Em quanto tempo o budget de 30 dias acaba?',['15 dias','30 dias','3 dias'],0,'Burn = 1 / 0,5 = 2× → 15 dias.'),
  tarefa:{texto:'Sem incidente, o serviço está “sempre violando” o SLO. Ajuste para que, por <b>24 blocos</b>, o <b>burn 1h fique abaixo de 1×</b> mantendo um SLO <b>de pelo menos 99,9%</b> (o SLA é 99,5%).',setup:{slo:4,incidente:0},restricao:c=>c.slo>=2&&c.incidente===0,
   check:P=>P.s.b>=24&&P.s.bL<1,dica:'Compare o erro de fundo real com o budget que cada SLO permite. Reinicie o palco depois de ajustar.',ok:'SLO coerente com a realidade e acima do SLA: o budget passa a ser uma régua útil.'}},
 {id:'alertas',nome:'Alerta por burn rate multijanela',curto:'Alertas',
  main:Q('Limiar “erro > 1%” com picos de 2% de 5 min. O plantão recebe…',['Só o incidente real','Pages em cada pico, sem ação possível','Nada'],1,'Limiar instantâneo não sabe quanto budget foi gasto.',
   {setup:{alerta:0,ruido:true,incidente:0},rotulo:'limiar',ate:P=>(P.c.falsos||0)>=2,tempo:12,resultado:P=>`${P.c.falsos||0} pages não acionáveis.`}),
  nar:Q('Para que serve a janela curta (5 min) na regra multijanela?',['Detectar mais rápido','Confirmar que o problema ainda acontece e resetar rápido após mitigar','Gerar mais pages'],1,'A longa dá significância; a curta dá reset.'),
  devil:Q('Então basta a janela de 5 min com limiar 14,4×, que é rápida e simples. Certo?',['Certo','Não: picos de 5 min disparariam; a longa filtra ruído','Certo se o tráfego for alto'],1,'Cada janela cobre uma fraqueza da outra.'),
  explica:'Page em burn(1h) ≥ 14,4 <b>e</b> burn(5m) ≥ 14,4 (2% do budget em 1h); page em burn(6h) ≥ 6 e burn(30m) ≥ 6 (5% em 6h); ticket em burn(3d) ≥ 1 e burn(6h) ≥ 1. Todo page precisa ser acionável e ter runbook.',
  reteste:Q('Degradação de 0,15% contínua com SLO 99,9% (burn 1,5×). O que deve acontecer?',['Page imediato','Ticket: não urgente, mas tem dono','Nada'],1,'Queima lenta não justifica acordar alguém, mas não pode ser ignorada.'),
  tarefa:{texto:'Há picos curtos e um incidente real de 2%. Faça o plantão ser acionado <b>pelo incidente</b>, com <b>zero pages não acionáveis</b> e o alerta <b>parando em até 1 bloco</b> após a mitigação. Rode até o incidente ser resolvido e mais 6 blocos.',setup:{alerta:0,ruido:true},
   check:P=>P.s.resolvidos>=1&&P.s.b>=P.s.resolvidoEm+6&&!(P.c.cliente)&&!(P.c.falsos)&&(P.c.preso||0)<=1,dica:'Pense em significância (janela longa) e em reset (janela curta). Reinicie o palco depois de trocar.',ok:'Um page, no incidente certo, e silêncio logo após a mitigação.'}},
 {id:'resposta',nome:'Resposta a incidente e runbook',curto:'Resposta',
  main:Q('Queda de 10% sem runbook. Quanto tempo de impacto?',['~15 min','~70 min','~6 horas'],1,'Detecção rápida (~10 min), mas mitigação do zero (~60 min).',
   {setup:{incidente:3,runbook:false},rotulo:'sem runbook',ate:P=>P.s.resolvidos>=1,tempo:12,resultado:P=>`Impacto: ${P.s.ultimoImpacto*5} min.`}),
  nar:Q('Durante o incidente, a prioridade do plantão é…',['Achar a causa raiz','Mitigar o impacto (rollback, flag, failover)','Escrever o postmortem'],1,'Mitigar primeiro; investigar depois.'),
  devil:Q('Rollback esconde a evidência do bug. Melhor investigar em produção antes, certo?',['Certo','Não: guarde evidência (logs, dump, versão) e mitigue; cada minuto de queda gasta budget e cliente','Depende do humor'],1,'Coleta rápida de evidência e mitigação andam juntas.'),
  explica:'Papéis: Incident Commander, Ops e Comunicação. Runbook por alerta com passos verificáveis (rollback, desligar feature flag, escalar). MTTR = detecção + diagnóstico + mitigação; runbook ataca o diagnóstico.',
  reteste:Q('Qual item NÃO pertence a um runbook?',['Comando de rollback','Critério para escalar','Senha do banco em texto'],2,'Segredos ficam no cofre; o runbook aponta onde pedir acesso.'),
  tarefa:{texto:'Incidente de 10%. Faça-o ser resolvido com <b>no máximo 30 min de impacto</b>.',setup:{incidente:3,runbook:false},
   check:P=>P.s.resolvidos>=1&&P.s.ultimoImpacto*5<=30,dica:'A detecção já está boa. O que encurta o diagnóstico? Reinicie o palco após mudar.',ok:'Detecção ~10 min + mitigação guiada ~15 min.'}},
 {id:'postmortem',nome:'Postmortem sem culpa',curto:'Postmortem',
  main:Q('Postmortem com caça ao culpado. O que acontece depois?',['Nada volta a falhar','O mesmo incidente recorre','O SLO sobe'],1,'A condição que permitiu o erro continua no sistema.',
   {setup:{postmortem:false},rotulo:'culpado',ate:P=>(P.c.recorr||0)>=1,tempo:26,resultado:P=>`${P.c.recorr||0} recorrência(s).`}),
  nar:Q('Uma boa action item é…',['“Ter mais cuidado no deploy”','“Adicionar canary com análise de SLI no pipeline do Ledger — dono: time X — prazo: 2 sprints”','“Treinar o João”'],1,'Concreta, verificável, com dono e prazo.'),
  devil:Q('Sem culpa, ninguém se responsabiliza. Não é melhor punir para dar exemplo?',['Sim','Não: punição faz esconder informação; responsabilidade fica nas ações do time','Só em incidente grave'],1,'Postmortem honesto depende de segurança para contar o que aconteceu.'),
  explica:'Postmortem sem culpa: linha do tempo, impacto (min e % do budget), causas contribuintes, o que ajudou, o que atrapalhou, action items com dono e prazo. Pergunte “que condição permitiu isso?”, não “quem errou?”.',
  reteste:Q('Quando fazer postmortem?',['Só em queda total','Quando um gatilho definido é atingido (ex.: > 10% do budget, page de alta severidade, perda de dado)','Nunca'],1,'Gatilhos explícitos evitam negociação caso a caso.'),
  tarefa:{texto:'Resolva o incidente e garanta <b>zero recorrências</b> por <b>50 blocos</b> após a resolução.',setup:{postmortem:false},
   check:P=>P.s.resolvidos>=1&&P.s.b>=P.s.resolvidoEm+50&&!(P.c.recorr),dica:'O que sai do postmortem precisa mudar o sistema. Reinicie o palco depois de ajustar.',ok:'A ação corretiva removeu a condição que causava o incidente.'}}],

diagnostico:[
 Q('Qual é o melhor SLI de disponibilidade de uma API?',['CPU média','Req não-5xx / req válidas no gateway','Pods prontos','Não sei'],1,'',{skill:'sli'}),
 Q('SLO 99,9%, erro atual 2%. Burn rate?',['2×','20×','200×','Não sei'],1,'',{skill:'budget'}),
 Q('Por que alertas multijanela usam uma janela curta?',['Para ter mais pages','Para resetar rápido e confirmar que ainda acontece','Para economizar disco','Não sei'],1,'',{skill:'alertas'}),
 Q('No incidente, o primeiro objetivo é…',['Causa raiz','Mitigar','Culpado','Não sei'],1,'',{skill:'resposta'}),
 Q('Postmortem sem culpa significa…',['Ninguém é responsável','Corrigir condições sistêmicas sem punir quem agiu de boa-fé','Não documentar','Não sei'],1,'',{skill:'postmortem'})],

final:{pergunta:Q('Tudo errado: SLI de processo, alerta por limiar com picos, sem runbook, caça ao culpado e SLO 99,99%. Por onde começar?',['Escrever postmortem','Medir o SLI do lado do usuário e definir SLO realista: sem régua certa, alerta e budget mentem','Contratar mais plantonistas','Subir o limiar do alerta'],1,'Sem SLI e SLO corretos, as demais peças otimizam o número errado.',
  {setup:{sliUsuario:false,alerta:0,ruido:true,runbook:false,postmortem:false,slo:4},rotulo:'operação em pane',tempo:4}),
 tarefa:{texto:'Recupere a operação: SLO <b>≥ 99,9%</b>, incidente <b>resolvido gastando ≤ 5% do budget</b>, <b>zero pages não acionáveis</b>, <b>nada descoberto por cliente</b> e <b>zero recorrências</b> por 50 blocos. Ajuste e use “Reiniciar palco”.',
  setup:{sliUsuario:false,alerta:0,ruido:true,runbook:false,postmortem:false,slo:4},restricao:c=>c.slo>=2&&c.ruido&&c.incidente>=2,
  check:P=>P.s.resolvidos>=1&&P.s.ultimoGasto<=5&&!(P.c.falsos)&&!(P.c.cliente)&&!(P.c.recorr)&&P.s.b>=P.s.resolvidoEm+50,
  dica:'Cinco peças: o que medir, a meta, como alertar, como mitigar e como aprender. Mantenha os picos ligados.',ok:'SLI certo, SLO realista, alerta acionável, mitigação rápida e aprendizado que muda o sistema.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos, domínio fictício)',blocos:[{tipo:'percurso',itens:[
  {nome:'Case 1 — Definir o primeiro SLO',passos:[{fase:'Contexto',d:'API de consulta de saldo sem meta. Histórico de 90 dias: 99,93% de disponibilidade.'},{fase:'Decisão',d:'SLO 99,9% (abaixo do histórico, acima do SLA de 99,5%). Latência: 99% em até 800 ms.'},{fase:'Por quê',d:'Meta alcançável que ainda protege o cliente; 99,99% exigiria redundância do banco que não existe.'}],fim:'Budget mensal de ~43 min vira régua de priorização.',risco:'Copiar o histórico como meta: congela a qualidade atual, boa ou ruim.'},
  {nome:'Case 2 — Fadiga de alerta no plantão',passos:[{fase:'Sintoma',d:'40 pages por semana, 35 sem ação. Plantonista silencia o canal.'},{fase:'Mudança',d:'Alertas de causa (CPU, memória, fila) viram dashboard ou ticket; page só por burn rate multijanela.'},{fase:'Medida',d:'Pages/semana e % acionáveis passam a ser métricas do time.'}],fim:'Menos pages, e cada um com runbook.',risco:'Apagar alertas de causa que eram a única cobertura de uma dependência sem SLI.'},
  {nome:'Case 3 — Budget esgotado com roadmap apertado',passos:[{fase:'Contexto',d:'Três incidentes no mês consumiram 130% do budget. Produto quer lançar Pix agendado.'},{fase:'Política',d:'Política acordada antes: congelar features, exceto segurança, até burn 30 dias < 1.'},{fase:'Negociação',d:'Lançar com feature flag desligada e canary de 1% só depois das action items.'}],fim:'Decisão por regra, não por quem grita mais.',risco:'Política sem patrocínio executivo vira letra morta no primeiro conflito.'}]}]},
 {tipo:'html',titulo:'Fontes (consultadas em dez/2026)',html:'<ul><li>Google, <i>Site Reliability Engineering</i> (2016): caps. 4 (SLOs), 6 (Monitoring), 14 (Managing Incidents), 15 (Postmortem Culture). sre.google/books</li><li>Google, <i>The Site Reliability Workbook</i> (2018): “Implementing SLOs”, “Alerting on SLOs” (tabela 14,4×/6×/1×), “Error Budget Policy”.</li><li>Prometheus: recording rules e alerting rules (prometheus.io/docs).</li></ul><p class="muted">Os limiares 14,4/6/1 e as janelas são recomendações de ponto de partida, não leis; ajuste ao seu tráfego. Tempos de mitigação do palco (15 e 60 min) são hipotéticos.</p>'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> Observabilidade (métricas, golden signals) → SLI.','<b>Núcleo:</b> SLI → SLO → error budget → burn rate → alerta multijanela.','<b>Operação:</b> page acionável → Incident Command → runbook → mitigação → postmortem sem culpa → action items.','<b>Ligações:</b> CI/CD (canary com análise de SLI), Resiliência (timeouts e fallback reduzem burn), Performance (SLI de latência), sd-tolerancia-falhas (RTO/RPO, failover).','<b>Próximo:</b> Performance Engineering (percentis e tail latency).']}]
};
})();
