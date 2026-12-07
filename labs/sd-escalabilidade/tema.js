/* Tema: Escalabilidade e capacity planning (trilha System Design Engineering, parte 1). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const DB_CAP=60000,QPR=2,HIT=.8,SLO=250,ALVO_AS=.6,MAX_INST=100;
const ALG=['round robin','least connections','weighted'];

/* ---------- modelo (hipotético, determinístico) ----------
 Capacidade por instância e do banco são premissas didáticas, não benchmarks.
 Desbalanceamento: RR em frota mista 1,5×; least-conn 1,15×; weighted 1,0×; sessão sticky ×1,4.
 p99 ≈ (30 ms + chamadas internas + 80 ms se ≥1% das requisições pegam cauda) × (1 + ρ²). */
function modelo(c,inst){
 const origem=c.rps*1000*(1-c.cdn/100)*(c.pico?3:1);
 const fm=c.mista?.75:1;
 let f=c.alg===2?1:c.alg===1?(c.mista?1.15:1):(c.mista?1.5:1);if(!c.stateless)f*=1.4;
 const capApp=inst*c.capInst*fm;
 const rApp=origem*f/capApp,dbq=origem*QPR*(c.cache?1-HIT:1),rDb=dbq/DB_CAP;
 const rMax=Math.max(rApp,rDb),garg=rApp>=rDb?'app':'banco';
 const err=rMax>1?1-1/rMax:0;
 const tail=1-Math.pow(.99,c.fan);
 const p99=Math.round((30+(c.paralelo?10:10*c.fan)+(tail>=.01?80:0))*(1+Math.pow(Math.min(rMax,1),2)));
 return {origem,f,capApp,rApp,dbq,rDb,rMax,garg,err,p99,tail};
}
function calc(P){const c=P.cfg,s=P.s;
 if(c.autoscale){const m0=modelo(c,s.inst);const alvo=Math.min(MAX_INST,Math.max(c.inst,Math.ceil(m0.origem*m0.f/(c.capInst*(c.mista?.75:1)*ALVO_AS))));
  if(s.inst<alvo){s.inst=Math.min(alvo,s.inst+2);P.log('scale-out',{inst:s.inst})}else if(s.inst>alvo){s.inst=Math.max(alvo,s.inst-1)}}
 else s.inst=c.inst;
 s.m=modelo(c,s.instEf());P.count('calc')}
function segundo(P){const s=P.s,m=s.m;if(!m)return;
 const k=m.err>0?'fail':(m.rMax>.8||m.p99>SLO)?'mid':'ok';
 if(m.err>0)P.count('segErro');P.win('seg',k);P.log('segundo',{k,util:+m.rMax.toFixed(2),p99:m.p99})}
function token(P){const c=P.cfg,s=P.s,m=s.m;if(!m)return;s.k++;
 s.acc+=m.err;let tipo='ok';if(s.acc>=1){s.acc-=1;tipo='fail'}else if(m.rMax>.8)tipo='mid';
 if(c.cdn>0&&s.k%Math.max(1,Math.round(100/c.cdn))===0){P.send('cli','cdn','ok',()=>P.send('cdn','cli','ok'));return}
 const alvo=['a1','a2','a3'][s.k%3];
 P.path(['cli','lb',alvo],tipo,()=>{if(tipo==='fail'){P.flash(alvo,'alert');return}
  if(alvo==='a1'&&c.cache)P.send('a1','cache','ok');else P.send(alvo,'db',m.rDb>1?'fail':m.rDb>.8?'mid':'ok')})}

const palco={
 nodes:[
  {id:'cdn',label:'CDN',x:.36,y:.16},{id:'a1',label:'App A',x:.62,y:.16},{id:'cache',label:'Cache',x:.88,y:.16},
  {id:'cli',label:'Clientes',x:.1,y:.5},{id:'lb',label:'LB',x:.36,y:.5},{id:'a2',label:'App B',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'auto',label:'Autoscaler',x:.36,y:.84},{id:'a3',label:'App C',x:.62,y:.84}],
 edges:[{from:'cli',to:'cdn',show:c=>c.cdn>0},{from:'cli',to:'lb'},{from:'lb',to:'a1'},{from:'lb',to:'a2'},{from:'lb',to:'a3'},
  {from:'a1',to:'cache',show:c=>c.cache},{from:'a1',to:'db'},{from:'a2',to:'db'},{from:'a3',to:'db'},{from:'cache',to:'db',dash:true,show:c=>c.cache},
  {from:'auto',to:'a3',dash:true,show:c=>c.autoscale}],
 defaults:{rps:30,inst:20,capInst:2000,stateless:true,alg:1,mista:false,cdn:0,cache:true,autoscale:false,pico:false,fan:3,paralelo:true},
 controls:[
  {type:'range',key:'rps',label:'Carga (mil req/s)',min:10,max:150,step:10,fmt:v=>v+' mil/s'},
  {type:'range',key:'inst',label:'Instâncias (base)',min:2,max:80,step:2},
  {type:'range',key:'capInst',label:'Capacidade por instância (vertical)',min:1000,max:5000,step:500,fmt:v=>v+' req/s'},
  {type:'toggle',key:'stateless',label:'Sessão',onTxt:'stateless (token/Redis)',offTxt:'em memória + sticky'},
  {type:'range',key:'alg',label:'Balanceamento',min:0,max:2,fmt:v=>ALG[v]},
  {type:'toggle',key:'mista',label:'Frota',onTxt:'mista (metade com 50%)',offTxt:'homogênea'},
  {type:'range',key:'cdn',label:'Tráfego servido pela CDN',min:0,max:80,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'cache',label:'Cache de leitura (80% hit)'},
  {type:'toggle',key:'autoscale',label:'Autoscaling (alvo 60%)'},
  {type:'toggle',key:'pico',label:'Pico ×3'},
  {type:'range',key:'fan',label:'Chamadas internas por requisição',min:1,max:12},
  {type:'toggle',key:'paralelo',label:'Chamadas internas',onTxt:'em paralelo',offTxt:'em sequência'}],
 presets:[
  {label:'100 mil req/s com 10 instâncias',cfg:{rps:100,inst:10}},
  {label:'Sessão sticky',cfg:{rps:60,inst:40,stateless:false}},
  {label:'Frota mista com round robin',cfg:{mista:true,alg:0,rps:45,inst:40}},
  {label:'Banco sem cache',cfg:{cache:false,rps:60,inst:60}},
  {label:'Pico ×3 sem autoscaling',cfg:{pico:true}},
  {label:'Fan-out de 10 em sequência',cfg:{fan:10,paralelo:false}}],
 counters:[
  {key:'carga',label:'Na origem',get:P=>P.s.m?Math.round(P.s.m.origem/1000)+' mil/s':'—',dep:['calc']},
  {key:'instC',label:'Instâncias',get:P=>String(P.s.inst),dep:['calc']},
  {key:'util',label:'Gargalo',get:P=>P.s.m?Math.round(P.s.m.rMax*100)+'% '+P.s.m.garg:'—',dep:['calc'],tone:'mid'},
  {key:'e503',label:'503 agora',get:P=>P.s.m?(P.s.m.err*100).toFixed(0)+'%':'—',dep:['calc'],tone:'fail'},
  {key:'p99',label:'p99 estimado',get:P=>P.s.m?P.s.m.p99+' ms':'—',dep:['calc']},
  {key:'segErro',label:'Segundos com 503',tone:'fail'}],
 windows:[{key:'seg',label:'SLO por segundo (≤80% e p99 ≤ 250 ms)',size:10}],
 legend:[['ok','dentro do SLO'],['mid','utilização > 80% ou p99 acima do SLO'],['fail','requisições recusadas (503)'],['mute','—']],
 configNome:'capacity plan (simulação)',
 init(P){const s={inst:P.cfg.inst,acc:0,k:0,m:null};s.instEf=function(){const base=Math.min(this.inst,P.cfg.inst);return P.cfg.stateless?this.inst:base+(this.inst-base)*.5};s.m=modelo(P.cfg,P.cfg.inst);return s},
 tick(P){P.every('calc',.5,()=>calc(P));P.every('seg',1,()=>segundo(P));P.every('tk',.35,()=>token(P))},
 paint(P){const c=P.cfg,s=P.s,m=s.m;if(!m)return;const st=r=>r>1?'alert':r>.8?'mid':'on';
  P.node('cli',{st:'idle',sub:c.rps*(c.pico?3:1)+' mil/s'});
  P.node('cdn',{st:c.cdn?'on':'off',sub:c.cdn?c.cdn+'% na borda':'sem CDN'});
  P.node('lb',{st:'on',sub:ALG[c.alg]});
  const media=m.origem/m.capApp;
  P.node('a1',{st:st(media),sub:Math.round(media*100)+'% média'});
  P.node('a2',{st:st(media),sub:s.inst+' × '+c.capInst});
  P.node('a3',{st:st(m.rApp),sub:'mais quente '+Math.round(m.rApp*100)+'%'});
  P.node('cache',{st:c.cache?'on':'off',sub:c.cache?'hit 80%':'desligado'});
  P.node('db',{st:st(m.rDb),sub:Math.round(m.dbq/1000)+' mil q/s · '+Math.round(m.rDb*100)+'%'});
  P.node('auto',{st:c.autoscale?'on':'off',sub:c.autoscale?'→ '+s.inst+' inst.':'desligado'})},
 configText(c){const m=modelo(c,c.inst);return ['# capacity plan (premissas hipotéticas)',
  'carga_cliente: '+c.rps*1000+' req/s'+(c.pico?'  × 3 (pico)':''),
  'cdn_offload: '+c.cdn+'%',
  'app:',
  '  instancias_base: '+c.inst+(c.autoscale?'   # autoscaling até '+MAX_INST+', alvo '+ALVO_AS*100+'%':''),
  '  capacidade_por_instancia: '+c.capInst+' req/s'+(c.mista?'   # metade da frota com 50%':''),
  '  sessao: '+(c.stateless?'stateless':'sticky  # sessão em memória'),
  '  balanceamento: '+ALG[c.alg],
  'banco:',
  '  capacidade: '+DB_CAP+' queries/s',
  '  queries_por_requisicao: '+QPR,
  '  cache_leitura: '+(c.cache?'hit '+HIT*100+'%':'nenhum'),
  'chamadas_internas: '+c.fan+' '+(c.paralelo?'em paralelo':'em sequência'),
  '# conta com as instâncias base:',
  '#   app   = '+Math.round(m.origem)+' × '+m.f.toFixed(2)+' ÷ '+Math.round(m.capApp)+' = '+(m.rApp*100).toFixed(0)+'%',
  '#   banco = '+Math.round(m.dbq)+' ÷ '+DB_CAP+' = '+(m.rDb*100).toFixed(0)+'%',
  '#   p99  ≈ '+m.p99+' ms (SLO '+SLO+')'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,m=s.m;if(!m)return 'Calculando…';const t=[];
  t.push(`Origem recebe <b>${Math.round(m.origem/1000)} mil req/s</b>${c.cdn?` (CDN absorve ${c.cdn}%)`:''}. Instância mais quente a <b>${Math.round(m.rApp*100)}%</b>; banco a <b>${Math.round(m.rDb*100)}%</b>. Gargalo: <b>${m.garg}</b>.`);
  if(m.f>1)t.push(`Desbalanceamento de ${m.f.toFixed(2)}×: a instância mais carregada recebe mais que a média${!c.stateless?' (sessão sticky)':''}${c.mista&&c.alg!==2?' (algoritmo não conhece a capacidade de cada instância)':''}.`);
  if(m.err>0)t.push(`<b>${(m.err*100).toFixed(0)}%</b> das requisições recusadas (503).`);
  if(m.p99>SLO)t.push(`p99 estimado <b>${m.p99} ms</b> acima do SLO; ${c.paralelo?'':'chamadas em sequência somam latência; '}${(m.tail*100).toFixed(1)}% das requisições pegam pelo menos uma chamada lenta.`);
  if(c.autoscale)t.push(`Autoscaling levou a frota a ${s.inst} instâncias.`);
  return t.join(' ')}
};

const fl=rows=>rows.map(r=>({t:r[0],d:r[1],foco:r[2],caminho:r[3],tipo:r[4],code:r[5]}));

window.TEMA={
id:'sd-escalabilidade',titulo:'Escalabilidade e capacity planning',curto:'SD: escalabilidade',alvo:4,
premissa:'Nível assumido: dev backend intermediário. API de consulta de saldo/extrato do Banco Aurora (fictício). Capacidades (2.000 req/s por instância, 60 mil queries/s no banco, 80% de hit) são premissas didáticas, não benchmarks: em projeto real, meça com teste de carga.',
palco,
inicio:{titulo:'Escalar é encontrar o próximo gargalo, com conta na mão',
 lead:'Escalabilidade é a capacidade de atender mais carga adicionando recursos de forma previsível. Capacity planning é fazer a conta antes: quanto tráfego, em que pico, quanto cada peça aguenta, onde está o gargalo. Neste lab você dimensiona uma API de 100 mil req/s e vê por que “mais instâncias” nem sempre resolve.',
 pontos:[['Vertical × horizontal','Vertical: máquina maior (simples, tem teto e ponto único). Horizontal: mais máquinas (exige stateless e balanceamento).'],
  ['Stateless','Estado fora da instância (token, Redis, banco) permite qualquer instância atender qualquer requisição, escalar e substituir.'],
  ['Throughput × latência','Perto de 100% de utilização a fila cresce e a latência explode. Planeje com folga (ex.: 60–70%).'],
  ['Gargalo','O sistema escala até a peça mais fraca. Dobrar instâncias com o banco saturado só aumenta a fila no banco.'],
  ['Prova deste lab','Dimensionar 100 mil req/s com premissas e contas explícitas, dentro de um orçamento de capacidade e com p99 ≤ 250 ms.']]},
labIntro:'Os tokens são uma amostra do tráfego; a utilização, os 503 e o p99 vêm de um modelo determinístico mostrado no trecho de configuração (com a conta). A janela registra um segundo por quadrado.',

context:[
 {titulo:'30 mil req/s, tudo verde',cfg:{},
  texto:'20 instâncias de 2.000 req/s = 40 mil de capacidade. A 30 mil, utilização de 75%. Banco protegido por cache. p99 abaixo de 250 ms.',olhe:'a conta no trecho de configuração e a janela verde.',foco:['lb','a2']},
 {titulo:'Chega o pico ×3',cfg:{pico:true},
  texto:'90 mil req/s contra 40 mil de capacidade: 225% de utilização. Mais da metade das requisições recebe 503. Fila não salva: a diferença precisa de capacidade ou de rejeição controlada.',olhe:'“503 agora” e os segundos vermelhos.',foco:['a3']},
 {titulo:'Autoscaling reage, com atraso',cfg:{pico:true,autoscale:true},
  texto:'O autoscaler mira 60% de utilização e adiciona instâncias aos poucos. Os primeiros segundos ainda falham: escalar leva tempo (provisionar, subir JVM, aquecer).',olhe:'as instâncias subindo e a janela voltando ao verde.',foco:['auto','a3']},
 {titulo:'O gargalo muda de lugar',cfg:{cache:false,rps:60,inst:60},
  texto:'Com 60 instâncias a app sobra, mas sem cache o banco recebe 120 mil queries/s para 60 mil de capacidade. Adicionar instâncias só piora a fila no banco.',olhe:'o nó Banco em vermelho e o gargalo apontando “banco”.',foco:['db']},
 {titulo:'Sessão sticky desbalanceia',cfg:{stateless:false,rps:60,inst:40},
  texto:'Com sessão em memória, o LB gruda clientes em instâncias. A carga não se redistribui: a instância mais quente passa de 100% enquanto outras sobram.',olhe:'“mais quente” no App C acima da média.',foco:['a3','lb']},
 {titulo:'Fan-out amplifica a cauda',cfg:{fan:10,paralelo:false},
  texto:'Cada requisição chama 10 serviços internos em sequência. Mesmo que cada um tenha p99 bom, a chance de pegar pelo menos uma chamada lenta é ~9,6%, e as latências somam.',olhe:'o p99 estimado acima do SLO.',foco:['a2']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Escala vertical','<p>Mais CPU/memória na mesma máquina. Simples, sem mudança de código; tem teto físico e de custo, e continua ponto único de falha.</p>'],
  ['Escala horizontal','<p>Mais instâncias atrás de um balanceador. Quase sem teto na camada stateless; exige que o estado viva fora, e empurra o gargalo para dependências (banco, cache, terceiros).</p>'],
  ['Stateless × stateful','<p>Stateless: qualquer instância atende. Stateful (sessão em memória, cache local obrigatório, conexões WebSocket) exige sticky, migração de estado ou particionamento.</p>'],
  ['Balanceamento','<ul><li><b>Round robin</b>: rodízio; bom com frota igual e requisições parecidas.</li><li><b>Least connections</b>: manda para quem tem menos conexões abertas; adapta-se a durações variáveis.</li><li><b>Weighted</b>: peso por capacidade; necessário em frota heterogênea.</li></ul>'],
  ['Autoscaling','<p>Ajusta instâncias por métrica (CPU, req/s, lag). Tem atraso (detecção + provisionamento + warm-up) e limites (cotas, conexões do banco). Não substitui folga para picos instantâneos.</p>'],
  ['CDN','<p>Cache na borda para conteúdo cacheável (estático, respostas públicas). Não ajuda em respostas personalizadas como saldo, a menos que haja cache privado com cuidado.</p>'],
  ['Throughput × latência (Little e filas)','<p>Lei de Little: concorrência = taxa × tempo (L = λW). Perto da saturação, a espera em fila cresce de forma não linear; por isso o alvo de utilização fica abaixo de 100%.</p>'],
  ['Hotspot e fan-out','<p>Hotspot: uma chave/instância recebe carga desproporcional. Fan-out: uma requisição gera N internas; amplifica carga e cauda de latência (“The Tail at Scale”, Dean e Barroso, 2013).</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Escala vertical','Carga cabe em uma máquina maior com folga; componente difícil de distribuir (banco primário)','Crescimento contínuo ou requisito de tolerar perda de uma máquina','Simplicidade; teto e ponto único de falha'],
   ['Escala horizontal stateless','Serviço sem estado local, tráfego variável','Estado em memória que não pode ser externalizado','Elasticidade; paga LB, estado externo e gargalo empurrado para dependências'],
   ['Autoscaling','Picos previsíveis ou graduais, cotas disponíveis','Picos de segundos, warm-up longo, dependência com limite fixo','Custo proporcional; atraso de reação'],
   ['Cache/CDN','Leitura repetida, tolerância a dado levemente velho','Dado que precisa ser exato a cada leitura sem invalidação confiável','Corta carga; paga invalidação e risco de dado velho'],
   ['Provisionar folga fixa','Picos súbitos, SLO rígido','Orçamento apertado e carga muito variável','Previsibilidade; custo ocioso'],
   ['Não escalar, rejeitar (load shedding)','Proteger o sistema acima de um limite','Tráfego legítimo e crítico sem alternativa','Disponibilidade parcial; clientes recusados']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Escalar a camada errada','<p>Mais instâncias com banco saturado aumentam conexões e contenção. Sinal: utilização da app baixa, latência do banco alta. Corrija o gargalo (cache, índice, réplica de leitura, particionamento).</p>'],
   ['Explosão de conexões','<p>Pool de 20 × 100 instâncias = 2.000 conexões; muitos bancos não aguentam. Use pool pequeno por instância, proxy de conexões e conta reversa a partir do limite do banco.</p>'],
   ['Autoscaling atrasado','<p>Detectar (1–2 min de métrica) + subir (segundos a minutos) + aquecer JVM. Pico súbito falha antes. Mitigações: folga mínima, escala agendada, load shedding.</p>'],
   ['Thundering herd','<p>Cache expira e todas as instâncias vão ao banco ao mesmo tempo. Mitigações no lab de Cache (coalescing, TTL com jitter).</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'API de saldo a 60 mil req/s; banco a 200% de utilização; app a 50%. Classifique cada ação.',itens:[
   ['Dobrar instâncias da app','Inadequada','A app não é o gargalo; aumenta pressão no banco.'],
   ['Cache de leitura com invalidação por evento','Adequada','Reduz queries no banco; aceitar consistência definida.'],
   ['Escala vertical do banco como ponte','Adequada','Compra tempo enquanto cache/réplicas entram; tem teto.'],
   ['CDN para o endpoint de saldo','Inadequada','Resposta personalizada e sensível; CDN pública não se aplica.'],
   ['Load shedding acima de um limite','Adequada','Protege o banco de colapso enquanto o gargalo é tratado.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',titulo:'Problem Statement, Requirements e Constraints',itens:[
   ['Problem Statement','<p>Dimensionar a API de consulta (saldo, extrato recente, dados da conta) do Banco Aurora (fictício) para 100 mil req/s no pico, com p99 ≤ 250 ms.</p>'],
   ['Requisitos funcionais','<ul><li>GET saldo, GET extrato (últimos 30 dias), GET dados da conta.</li></ul>'],
   ['Requisitos não funcionais','<ul><li>100 mil req/s de pico sustentado; picos de ×3 por minutos no dia de pagamento.</li><li>p99 ≤ 250 ms; erro &lt; 0,1%.</li><li>Tolerar a perda de uma zona de disponibilidade (AZ).</li></ul>'],
   ['Restrições','<ul><li>Banco: 60 mil queries/s (medido em teste de carga hipotético).</li><li>Instância: 2.000 req/s a 100% (medido, hipotético).</li><li>Orçamento: até 200 mil req/s de capacidade instalada de app.</li></ul>']]},
  {tipo:'tabela',titulo:'Capacity Estimation (conta da prova)',head:['Item','Premissa','Conta','Resultado'],rows:[
   ['Instâncias pelo throughput','2.000 req/s, alvo 70%','100.000 ÷ (2.000 × 0,7)','≈ 72 instâncias'],
   ['Perda de 1 de 3 AZs','as 2 restantes absorvem','72 × 3 ÷ 2','≈ 108 instâncias'],
   ['Queries no banco sem cache','2 por requisição','100.000 × 2','200 mil q/s (3,3× a capacidade)'],
   ['Com cache 80% hit','só 20% vai ao banco','200.000 × 0,2','40 mil q/s (67%)'],
   ['Concorrência (Little)','latência média 50 ms','100.000 × 0,05 s','≈ 5.000 requisições simultâneas'],
   ['Conexões ao banco','queries de 5 ms','40.000 × 0,005 s','≈ 200 em uso → pool ~2–3 por instância'],
   ['Banda de saída','2 KB por resposta','100.000 × 2 KB','≈ 200 MB/s ≈ 1,6 Gbit/s']],
   nota:'Premissas hipotéticas. Em entrevista, diga cada premissa e arredonde. O número de instâncias é o menos interessante; o insight é o banco e as conexões.'},
  {tipo:'acordeao',titulo:'Architecture, Communication e Data Strategy',itens:[
   ['Architecture','<p>Clientes → LB (least connections ou weighted) → app stateless (JWT, sem sessão local) em 3 AZs → cache distribuído → PostgreSQL primário + réplicas para extrato. Autoscaling por req/s com mínimo que cobre a perda de 1 AZ.</p>'],
   ['Communication','<p>Síncrono (o cliente espera a resposta). Chamadas internas em paralelo com timeout por chamada e orçamento total.</p>'],
   ['Data Strategy','<p>Saldo: cache curto com invalidação por evento de transferência, ou leitura na primária se exigir exatidão; extrato: réplica de leitura. Lab sd-dados aprofunda.</p>']]},
  {tipo:'tabela',titulo:'Failure Analysis',head:['Falha','Efeito','Mitigação'],rows:[
   ['Perda de 1 AZ','−33% de capacidade','Mínimo de instâncias dimensionado para 2 AZs'],
   ['Cache frio após deploy','Banco recebe 5× mais','Aquecimento gradual, rollout progressivo'],
   ['Pico súbito ×3','503 até escalar','Folga, escala agendada, shedding por prioridade'],
   ['Chamada interna lenta','p99 sobe','Timeout, paralelismo, hedged requests com cuidado']]},
  {tipo:'acordeao',titulo:'Scalability, Security, Trade-off Matrix e Decision Record',itens:[
   ['Scalability','<p>App escala horizontalmente até o limite do banco; próximo passo é réplica/partição de dados. Revisar quando o banco passar de 70%.</p>'],
   ['Security','<p>Rate limit por cliente no gateway, proteção contra abuso de endpoints caros, sem cache compartilhado de dados pessoais em CDN pública.</p>'],
   ['Trade-off Matrix','<table><tr><th>Decisão</th><th>Ganha</th><th>Paga</th></tr><tr><td>Stateless</td><td>elasticidade</td><td>estado em cache/token</td></tr><tr><td>Cache 80%</td><td>banco a 67%</td><td>invalidação, dado levemente velho</td></tr><tr><td>Alvo 70%</td><td>folga para picos</td><td>30% ocioso</td></tr><tr><td>Paralelismo interno</td><td>p99</td><td>mais conexões simultâneas</td></tr></table>'],
   ['Decision Record (ADR-004)','<p><b>Decisão:</b> app stateless em 3 AZs (mín. 108 instâncias de 2.000 req/s ou equivalente vertical), cache de leitura, LB weighted, autoscaling por req/s, chamadas internas paralelas. <b>Consequência:</b> custo da folga; dependência do cache. <b>Revisar:</b> após teste de carga real.</p>']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Throughput × latência','Throughput: quantas por segundo. Latência: quanto cada uma demora. Dá para aumentar uma e piorar a outra.'],
  ['Escalabilidade × performance','Performance: rápido com 1 usuário. Escalabilidade: continua previsível com 1 milhão.'],
  ['Elasticidade × escalabilidade','Elasticidade: ajustar recursos automaticamente com a carga.'],
  ['Média × percentil','Média de 50 ms com p99 de 2 s é um sistema com problema.']]}],

passosCfg:{},
passos:[
 {titulo:'Capacity planning em 6 passos',intro:'A mesma sequência serve para entrevista e para projeto.',passos:fl([
  ['1. Carga','Tráfego médio e de pico, com premissa: 100 mil req/s; pico ×3.',['cli']],
  ['2. Mix','Quanto é cacheável (CDN/cache), quanto vai ao banco, quantas chamadas internas.',['cdn','cache'],['cli','lb']],
  ['3. Capacidade por unidade','Medida em teste de carga, não estimada: 2.000 req/s por instância.',['a2']],
  ['4. Conta','Instâncias = carga × desbalanceamento ÷ (capacidade × alvo). Faça para cada camada.',['a1','a2','a3','db'],null,'ok','instancias = ceil(100_000 * 1.0 / (2_000 * 0.7)) // 72\nqueries   = 100_000 * 2 * (1 - 0.8)           // 40_000\npool      = 40_000 * 0.005 / 72                // ~3 conexões'],
  ['5. Gargalo','A menor capacidade relativa define o sistema. Hoje: banco sem cache.',['db'],['a2','db'],'fail'],
  ['6. Falhas e picos','Perda de AZ, cache frio, pico súbito: some a folga.',['auto'],['auto','a3'],'mid']])},
 {titulo:'Caminho de uma requisição',passos:fl([
  ['Clientes → CDN','Conteúdo cacheável responde na borda.',['cdn'],['cli','cdn']],
  ['Clientes → LB','O resto vai para a origem; o LB escolhe a instância.',['lb'],['cli','lb']],
  ['LB → instância','Algoritmo e pesos determinam a distribuição.',['a1','a2','a3'],['lb','a2']],
  ['Instância → cache','Hit: responde. Miss: vai ao banco.',['cache'],['a1','cache']],
  ['Instância → banco','Query com pool limitado e timeout.',['db'],['a2','db']]])},
 {titulo:'Balanceadores lado a lado',passos:[
  {t:'Round robin',d:'1, 2, 3, 1, 2, 3… Instância pequena recebe tanto quanto a grande.',estado:['frota mista','pequenas saturam']},
  {t:'Least connections',d:'Quem tem menos conexões abertas. Adapta-se a durações variáveis; não sabe a capacidade.',estado:['durações variadas','melhor distribuição']},
  {t:'Weighted',d:'Peso proporcional à capacidade (ou weighted least-connections).',estado:['frota mista','carga proporcional']}]}],

cenarios:[
 Q('100 mil req/s com 10 instâncias de 2.000. A utilização da app é…',['50%','100%','500%','Depende do banco'],2,
  '100.000 ÷ 20.000 = 5. Quatro quintos recebem 503.',
  {titulo:'Subdimensionado',situacao:'100 mil req/s, 10 instâncias.',skill:'estimativa',setup:{rps:100,inst:10},rotulo:'10 instâncias',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Utilização ${Math.round(P.s.m.rMax*100)}%, ${(P.s.m.err*100).toFixed(0)}% de 503.`,
   erros:['Dimensionar pela média do dia.','Esquecer o desbalanceamento e a folga.']}),
 Q('Sessão em memória com sticky. 60 mil req/s, 40 instâncias (80 mil de capacidade). O que acontece?',['75% em todas','Instância mais quente passa de 100%','Nada muda','Banco satura'],1,
  'Sticky impede redistribuir: 60 × 1,4 ÷ 80 = 105%.',
  {titulo:'Sticky',situacao:'Sessão em memória.',skill:'stateless',setup:{rps:60,inst:40,stateless:false},rotulo:'sticky',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Mais quente: ${Math.round(P.s.m.rApp*100)}%.`,
   erros:['Achar que mais instâncias resolvem sem redistribuir sessões.']}),
 Q('Frota mista e round robin. As instâncias pequenas…',['Ficam ociosas','Saturam primeiro','Recebem menos','Viram cache'],1,
  'RR não conhece capacidade. Weighted resolve.',
  {titulo:'Frota mista',situacao:'Metade da frota tem 50% da capacidade.',skill:'balanceamento',setup:{mista:true,alg:0,rps:45,inst:40},rotulo:'round robin',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Mais quente: ${Math.round(P.s.m.rApp*100)}% (fator ${P.s.m.f}).`,
   erros:['Assumir que least connections conhece a capacidade.']}),
 Q('Sem cache, 60 instâncias a 50%. Onde está o gargalo?',['App','Banco','LB','CDN'],1,
  '120 mil queries/s para 60 mil de capacidade.',
  {titulo:'Gargalo no banco',situacao:'Cache desligado.',skill:'gargalo',setup:{cache:false,rps:60,inst:60},rotulo:'sem cache',
   ate:P=>(P.c.segErro||0)>=3,tempo:6,resultado:P=>`Banco a ${Math.round(P.s.m.rDb*100)}%; app a ${Math.round(P.s.m.rApp*100)}%.`,
   erros:['Escalar a app olhando CPU da app.']}),
 Q('Pico ×3 sem autoscaling. E com autoscaling ligado depois?',['Ambos falham sempre','Sem: falha contínua; com: falha no início e recupera','Autoscaling evita qualquer erro','Nada muda'],1,
  'Autoscaling reage com atraso; folga ou shedding cobrem o intervalo.',
  {titulo:'Pico',situacao:'Carga triplica.',skill:'picos',antes:{pico:true},setup:{pico:true,autoscale:true},rotulo:'autoscaling',
   ate:P=>P.s.inst>=60,tempo:12,resultado:P=>`${P.s.inst} instâncias; ${P.c.segErro||0} segundos com 503.`,
   erros:['Confiar no autoscaling para picos de segundos.']}),
 Q('Fan-out de 10 chamadas em sequência. O p99…',['Fica igual','Sobe: latências somam e a cauda é amplificada','Cai','Depende da CDN'],1,
  '1 − 0,99¹⁰ ≈ 9,6% das requisições pegam ao menos uma chamada lenta.',
  {titulo:'Fan-out',situacao:'10 chamadas internas em sequência.',skill:'fanout',setup:{fan:10,paralelo:false},rotulo:'fan-out sequencial',
   ate:P=>P.s.m&&P.s.m.p99>SLO,tempo:4,resultado:P=>`p99 estimado ${P.s.m.p99} ms.`,
   erros:['Medir p99 de cada serviço isolado e concluir que o total está bom.']}),
 Q('CDN absorvendo 50% com 120 mil req/s e 40 instâncias. O que muda?',['Nada','A origem recebe 60 mil: cabe','Banco piora','p99 dobra'],1,
  'Offload na borda reduz origem e banco proporcionalmente, se o conteúdo for cacheável.',
  {titulo:'CDN',situacao:'Metade do tráfego é cacheável na borda.',skill:'gargalo',setup:{rps:120,inst:40,cdn:50},rotulo:'CDN 50%',
   ate:P=>(P.c.calc||0)>=6,tempo:4,resultado:P=>`Origem ${Math.round(P.s.m.origem/1000)} mil/s; app ${Math.round(P.s.m.rApp*100)}%.`,
   erros:['Pôr dados personalizados em CDN pública.']})],

skills:[
 {id:'estimativa',nome:'Estimativa de tráfego e capacidade',curto:'Estimativa',
  main:Q('100 mil req/s, 2.000 por instância, alvo 70%. Quantas instâncias?',['50','≈ 72','100','200'],1,'100.000 ÷ (2.000 × 0,7) ≈ 71,4.',
   {setup:{rps:100,inst:10},rotulo:'10 instâncias',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Utilização ${Math.round(P.s.m.rMax*100)}%.`}),
  nar:Q('Por que não dimensionar para 100% de utilização?',['Custa mais','Perto de 100% a fila e a latência explodem e não há folga para falhas','Por regulação'],1,'Filas não são lineares.'),
  devil:Q('Com 50 instâncias de 2.000 = 100 mil, está dimensionado, certo?',['Certo','Não: sem folga, qualquer desbalanceamento, perda de AZ ou pico gera 503','Certo, com autoscaling'],1,'Capacidade = carga é o limite, não o plano.'),
  explica:'Instâncias = <b>carga × desbalanceamento ÷ (capacidade medida × alvo)</b>. Some folga para perda de AZ e picos. Faça a conta para <b>cada camada</b> (app, banco, cache, terceiros), não só a app.',
  reteste:Q('Lei de Little: 100 mil req/s com 50 ms de latência → concorrência?',['500','5.000','50.000'],1,'λ × W = 100.000 × 0,05.'),
  tarefa:{texto:'Atenda <b>100 mil req/s</b> com os 10 últimos segundos dentro do SLO (utilização ≤ 80%, p99 ≤ 250 ms, sem 503).',setup:{rps:100,inst:10},restricao:c=>c.rps>=100&&!c.pico&&c.cdn===0,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'Faça a conta antes de mexer: carga ÷ (capacidade × alvo). Horizontal ou vertical, você escolhe.',ok:'Capacidade com folga para a carga declarada.'}},
 {id:'stateless',nome:'Stateless e escala horizontal',curto:'Stateless',
  main:Q('Sessão em memória com sticky. O que permite redistribuir a carga?',['Mais instâncias','Externalizar a sessão (token/Redis) e remover o sticky','Escala vertical'],1,'Stateless deixa o LB distribuir livremente.',
   {setup:{rps:60,inst:40,stateless:false},rotulo:'sticky',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Mais quente ${Math.round(P.s.m.rApp*100)}%.`}),
  nar:Q('Se uma instância stateful cai, as sessões dela…',['Migram sozinhas','São perdidas','Vão para o banco'],1,'Estado local morre com a instância.'),
  devil:Q('Redis para sessão cria um novo gargalo?',['Não','Pode: precisa ser dimensionado e replicado; mas é uma peça especializada e escalável','Sempre'],1,'Estado não some; muda de lugar.'),
  explica:'<b>Stateless</b>: estado fora da instância (JWT, Redis, banco). Permite escalar, balancear e substituir instâncias livremente. Sticky resolve no curto prazo, mas desbalanceia e perde sessões em falha.',
  reteste:Q('Conexões WebSocket tornam o serviço…',['Stateless','Stateful na conexão','Irrelevante'],1,'Conexão é estado.'),
  tarefa:{texto:'Com <b>no máximo 40 instâncias de 2.000</b> e 60 mil req/s, sem autoscaling, fique 10 segundos dentro do SLO.',setup:{rps:60,inst:40,stateless:false},restricao:c=>c.inst<=40&&c.capInst<=2000&&c.rps>=60&&!c.autoscale,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'Capacidade total sobra; o problema é como ela é usada.',ok:'Carga distribuída igualmente porque nenhuma instância guarda estado.'}},
 {id:'balanceamento',nome:'Algoritmos de balanceamento',curto:'Balanceamento',
  main:Q('Frota mista (metade com 50%). Qual algoritmo distribui proporcionalmente à capacidade?',['Round robin','Least connections','Weighted'],2,'Peso = capacidade.',
   {setup:{mista:true,alg:0,rps:45,inst:40},rotulo:'RR misto',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Mais quente ${Math.round(P.s.m.rApp*100)}%.`}),
  nar:Q('Round robin é bom quando…',['Frota igual e requisições parecidas','Frota mista','Sessões longas'],0,'Simples e justo nesse caso.'),
  devil:Q('Least connections resolve frota mista sozinho?',['Sim','Ajuda (a pequena acumula conexões), mas não conhece a capacidade; weighted é explícito','Não ajuda nada'],1,'Neste modelo, LC ainda deixa a pequena ~15% acima.'),
  explica:'<b>Round robin</b>: rodízio. <b>Least connections</b>: adapta-se a durações variáveis. <b>Weighted</b>: proporcional à capacidade. Em frota heterogênea, pese; em requisições de duração muito variável, prefira least-connections (ou weighted least-connections).',
  reteste:Q('Requisições de 10 ms misturadas com relatórios de 10 s favorecem…',['Round robin','Least connections','Hash fixo'],1,'Conexões abertas refletem o trabalho.'),
  tarefa:{texto:'Frota mista, <b>até 40 instâncias de 2.000</b>, 45 mil req/s, sem autoscaling: 10 segundos dentro do SLO.',setup:{mista:true,alg:0,rps:45,inst:40},restricao:c=>c.mista&&c.inst<=40&&c.capInst<=2000&&c.rps>=45&&!c.autoscale,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'O algoritmo sabe quanto cada instância aguenta?',ok:'Carga proporcional à capacidade de cada instância.'}},
 {id:'gargalo',nome:'Análise de gargalo',curto:'Gargalo',
  main:Q('App a 50%, banco a 200%. O que fazer?',['Mais instâncias','Reduzir carga no banco (cache, réplicas, índices)','Trocar o LB'],1,'Ataque o gargalo.',
   {setup:{cache:false,rps:60,inst:60},rotulo:'banco saturado',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`Banco ${Math.round(P.s.m.rDb*100)}%.`}),
  nar:Q('O throughput de um pipeline é limitado por…',['A etapa mais rápida','A etapa mais lenta (relativa à demanda)','A média'],1,'Teoria das restrições.'),
  devil:Q('Mais instâncias da app pelo menos não atrapalham, certo?',['Certo','Errado: mais conexões e mais concorrência no banco saturado pioram a fila','Certo, se forem pequenas'],1,'Escalar o lugar errado pode piorar.'),
  explica:'Calcule a utilização de <b>cada camada</b>; o maior ρ é o gargalo. Mudar outra camada não muda o throughput. Depois de corrigir, o gargalo <b>muda de lugar</b>: repita a análise.',
  reteste:Q('Após ligar o cache, o banco foi para 40%. O próximo gargalo provável é…',['O próprio banco','A app ou o cache','A CDN'],1,'Reavalie todas as camadas.'),
  tarefa:{texto:'Com 60 mil req/s, fique 10 segundos dentro do SLO sem passar de <b>60 instâncias</b>.',setup:{cache:false,rps:60,inst:60},restricao:c=>c.rps>=60&&c.inst<=60&&!c.autoscale,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'Olhe qual camada está acima de 100%.',ok:'Gargalo tratado onde estava.'}},
 {id:'picos',nome:'Picos e autoscaling',curto:'Picos',
  main:Q('Pico ×3 e orçamento de 20 instâncias base. O que absorve o pico?',['Nada','Autoscaling (com atraso) e/ou folga','Retry dos clientes'],1,'Escala elástica com mínimo definido.',
   {setup:{pico:true},rotulo:'pico',ate:P=>(P.c.segErro||0)>=2,tempo:5,resultado:P=>`${(P.s.m.err*100).toFixed(0)}% de 503.`}),
  nar:Q('Autoscaling reage em…',['Zero segundos','Tempo de métrica + provisionamento + warm-up','Sempre 1 hora'],1,'Há atraso.'),
  devil:Q('Com autoscaling, não preciso de folga mínima, certo?',['Certo','Não: picos súbitos e perda de AZ chegam antes da reação','Certo, em Kubernetes'],1,'Folga cobre o intervalo de reação.'),
  explica:'<b>Autoscaling</b> ajusta a frota por métrica com <b>atraso</b>. Combine com mínimo que cubra perda de AZ, escala agendada para picos previsíveis e load shedding para o excedente.',
  reteste:Q('Dia de pagamento às 8h todo mês sugere…',['Escala agendada antes das 8h','Só reativa','Nada'],0,'Pico previsível se antecipa.'),
  tarefa:{texto:'Pico ×3 com <b>no máximo 20 instâncias base</b>: termine com 10 segundos seguidos dentro do SLO.',setup:{pico:true,rps:30,inst:20},restricao:c=>c.pico&&c.inst<=20&&c.capInst<=2000&&c.rps>=30,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')&&P.s.inst>20},
   dica:'A base é limitada; o que pode crescer sozinho?',ok:'A frota cresceu com a carga; o custo extra só existe durante o pico.'}},
 {id:'fanout',nome:'Fan-out e cauda de latência',curto:'Fan-out',
  main:Q('10 chamadas internas em sequência estouram o p99. O que mudar sem cortar chamadas?',['Aumentar o SLO','Fazer as chamadas em paralelo com timeout','Mais instâncias'],1,'Latência vira o máximo, não a soma.',
   {setup:{fan:10,paralelo:false},rotulo:'sequencial',ate:P=>P.s.m&&P.s.m.p99>SLO,tempo:3,resultado:P=>`p99 ${P.s.m.p99} ms.`}),
  nar:Q('Com N chamadas, a chance de pegar ao menos uma acima do p99 de cada é…',['1%','1 − 0,99ᴺ','N%'],1,'Cresce com N.'),
  devil:Q('Em paralelo, o problema de cauda some?',['Sim','Não: soma vira máximo, mas a chance de pegar uma lenta continua 1 − 0,99ᴺ','Sim, com cache'],1,'Cauda amplificada continua; mitigue com timeouts, hedging e menos dependências.'),
  explica:'<b>Fan-out</b> multiplica carga e amplifica a <b>cauda</b>: em série as latências somam; em paralelo, vale a mais lenta. Mitigações: paralelizar, agregar, cache, timeout com resposta parcial, hedged requests (com cuidado de carga).',
  reteste:Q('Uma requisição chama 100 shards em paralelo. Cada shard tem p99 de 10 ms e cauda de 1 s. A requisição…',['Quase sempre 10 ms','Pega a cauda em ~63% das vezes','Nunca pega'],1,'1 − 0,99¹⁰⁰ ≈ 63%.'),
  tarefa:{texto:'O negócio exige <b>pelo menos 10 chamadas internas</b>. Fique 10 segundos dentro do SLO de p99.',setup:{fan:10,paralelo:false},restricao:c=>c.fan>=10,check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
   dica:'As chamadas dependem umas das outras?',ok:'Mesmo número de chamadas, latência do máximo em vez da soma.'}}],

diagnostico:[
 Q('100 mil req/s e 2.000 por instância a 100%: mínimo teórico de instâncias?',['20','50','200','Não sei'],1,'',{skill:'estimativa'}),
 Q('Sessão em memória dificulta…',['Escala horizontal','Logs','Testes','Não sei'],0,'',{skill:'stateless'}),
 Q('Frota mista pede balanceamento…',['Round robin','Weighted','Aleatório','Não sei'],1,'',{skill:'balanceamento'}),
 Q('App a 40% e banco a 150%: adicionar instâncias…',['Resolve','Não resolve','Resolve parcialmente sempre','Não sei'],1,'',{skill:'gargalo'}),
 Q('10 chamadas em série com cauda de 1% cada: fração afetada ≈',['1%','10%','50%','Não sei'],1,'',{skill:'fanout'})],

final:{pergunta:Q('100 mil req/s chegando; 20 instâncias, sessão sticky, sem cache, fan-out em sequência. Qual camada você olha primeiro?',['LB','A que tiver maior utilização relativa','A mais barata','O cliente'],1,'Gargalo primeiro; depois o próximo.',
  {setup:{rps:100,inst:20,capInst:2000,stateless:false,cache:false,fan:8,paralelo:false},rotulo:'100 mil req/s',tempo:4}),
 tarefa:{texto:'Prova: dimensione a API para <b>100 mil req/s</b> com <b>8+ chamadas internas</b> e orçamento de <b>200 mil req/s de capacidade de app</b> (instâncias × capacidade). Sem pico, sem CDN (respostas personalizadas). Fique <b>10 segundos seguidos</b> dentro do SLO. Anote a conta: instâncias, queries no banco, p99.',
  setup:{rps:100,inst:20,capInst:2000,stateless:false,cache:false,fan:8,paralelo:false},
  restricao:c=>c.rps>=100&&c.fan>=8&&c.inst*c.capInst<=200000&&!c.pico&&c.cdn===0&&!c.autoscale,
  check:P=>{const w=P.w.seg||[];return w.length>=10&&w.every(x=>x==='ok')},
  dica:'Quatro contas: capacidade da app com folga, distribuição da carga, queries no banco e p99 do fan-out.',ok:'Dimensionado com premissas: app com folga, carga distribuída, banco protegido e cauda sob controle.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'percurso',itens:[
  {nome:'1. Lançamento de feature',passos:[{fase:'Contexto',d:'Estimativa: 5 mil req/s.'},{fase:'Decisão',d:'6 instâncias com folga, sem autoscaling complexo.'},{fase:'Trade-off',d:'Custo ocioso pequeno.'}],fim:'Simples e previsível.',risco:'Superengenharia com 5 camadas de cache.'},
  {nome:'2. Dia de pagamento',passos:[{fase:'Contexto',d:'×3 às 8h, todo mês.'},{fase:'Decisão',d:'Escala agendada às 7h30 + autoscaling reativo + shedding de endpoints não críticos.'},{fase:'Trade-off',d:'Custo do pico pago 2 h por mês.'}],fim:'p99 estável.',risco:'Esquecer o pool do banco ao triplicar instâncias.'},
  {nome:'3. Dashboard com fan-out',passos:[{fase:'Contexto',d:'Tela chama 12 serviços.'},{fase:'Decisão',d:'BFF agrega em paralelo, timeout de 150 ms por chamada, resposta parcial.'},{fase:'Trade-off',d:'Blocos podem faltar na tela.'}],fim:'p99 cai; degradação graciosa.',risco:'Hedging sem limite dobra a carga interna.'}]}]},
 {tipo:'lista',titulo:'Fontes e leitura',itens:['Jeffrey Dean e Luiz André Barroso — “The Tail at Scale”, Communications of the ACM, 2013.','John D. C. Little — Lei de Little (L = λW), 1961.','Google SRE Book — capítulos de load balancing e handling overload.','Documentação do Kubernetes — Horizontal Pod Autoscaler (algoritmo e estabilização); confira a versão atual.','Martin Kleppmann — Designing Data-Intensive Applications, cap. 1 (carga e desempenho).']}],
mapa:[
 {tipo:'lista',titulo:'Onde este lab se encaixa',itens:['<b>Antes:</b> SD fundamentos, Acoplamento, Sync × async.','<b>Este lab:</b> vertical × horizontal, stateless, balanceamento, autoscaling, CDN, gargalo, estimativa, fan-out.','<b>Próximo:</b> Data architecture e database scaling (sd-dados).','<b>Aprofundamentos:</b> Cache, Performance Engineering, Cloud Native/Kubernetes, Rate limiting, Resiliência de APIs.']},
 {tipo:'tabela',titulo:'Sintoma → causa provável',head:['Sintoma','Causa provável'],rows:[['Uma instância quente, outras frias','Sticky ou algoritmo sem peso'],['App fria, latência alta','Gargalo em dependência'],['503 no começo do pico','Atraso do autoscaling'],['p99 alto com médias boas','Fan-out e cauda']]}]
};
})();
