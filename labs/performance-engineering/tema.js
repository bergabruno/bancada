/* Tema: Performance Engineering — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const DB_CORES=8,DB_CONTENCAO=16,FILA_MAX=2000;
const ms=v=>v==null?'—':v>=1000?(v/1000).toFixed(1)+' s':Math.round(v)+' ms';
const pc=v=>Math.round((v||0)*100)+'%';
const perc=(a,p)=>{if(!a.length)return null;const i=Math.min(a.length-1,Math.floor(p*a.length));return a[i]};

/* ---------- simulação determinística: 1 ms simulado por passo; chegadas de Poisson geradas por LCG com semente fixa (reprodutível), caminho lento a cada 25ª requisição ---------- */
function novaReq(P){const c=P.cfg,s=P.s;const id=s.id++;const slow=id%25===0;
 return {id,t0:s.tms,slow,cpuRem:(c.otimHot?0:4)+2,dbRem:slow?(c.batchN1?8:100):5,ph:'cpu'}}
function passo(P){const c=P.cfg,s=P.s,pr=s.prof,cp=s.cpuProf;s.tms++;
 while(s.nextArr<=s.tms){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;s.nextArr+=-Math.log((s.rng+.5)/4294967296)*1000/c.lam;const r=novaReq(P);
  if(s.ativos.length<c.threads)s.ativos.push(r);else if(s.fila.length<FILA_MAX)s.fila.push(r);else{s.rej++;s.rejJ++}}
 // CPU: processor sharing entre requisições em fase de CPU
 const cpuR=s.ativos.filter(r=>r.ph==='cpu');const k=cpuR.length;const rate=k?Math.min(1,c.cores/k):0;
 s.jCpu+=Math.min(k,c.cores)/c.cores;
 for(const r of cpuR){if(r.cpuRem>2){pr.hot++;cp.hot+=rate}else{pr.reg++;cp.reg+=rate}r.cpuRem-=rate;if(r.cpuRem<=1e-9){r.ph='wconn';s.connFila.push(r)}}
 while(s.connUso<c.conns&&s.connFila.length){const r=s.connFila.shift();r.ph='db';s.connUso++}
 pr.wconn+=s.connFila.length;pr.fila+=s.fila.length;
 const dbR=s.ativos.filter(r=>r.ph==='db');const kd=dbR.length;
 const dr=kd?Math.min(1,DB_CORES/kd)*(kd>DB_CONTENCAO?DB_CONTENCAO/kd:1):0;s.jDb+=Math.min(kd,DB_CORES)/DB_CORES;s.maxDb=Math.max(s.maxDb,kd);
 let fim=false;
 for(const r of dbR){if(r.slow)pr.n1++;else pr.db++;r.dbRem-=dr;if(r.dbRem<=1e-9){r.ph='ok';s.connUso--;const L=s.tms-r.t0;
  s.lat.push(L);if(s.lat.length>1500)s.lat.shift();s.done++;s.doneJ++;s.somaW+=L;if(L>300)s.lentas++;s.ult=L;fim=true}}
 if(fim){s.ativos=s.ativos.filter(r=>r.ph!=='ok');while(s.ativos.length<c.threads&&s.fila.length)s.ativos.push(s.fila.shift())}
 s.jL+=s.ativos.length+s.fila.length;s.jN++;
 const f=.9995;for(const k2 in pr)pr[k2]*=f;for(const k2 in cp)cp[k2]*=f;
 if(s.jN>=1000)janela(P)}
function janela(P){const s=P.s;const a=s.lat.slice().sort((x,y)=>x-y);
 s.p50=perc(a,.5);s.p95=perc(a,.95);s.p99=perc(a,.99);s.media=a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
 s.rho=s.jCpu/s.jN;s.rhoDb=s.jDb/s.jN;s.L=s.jL/s.jN;s.X=s.doneJ;s.W=s.doneJ?null:null;
 s.Wm=s.media;s.seg++;s.hist.push({p99:s.p99,rho:s.rho,X:s.X});if(s.hist.length>30)s.hist.shift();
 s.jCpu=0;s.jDb=0;s.jL=0;s.jN=0;s.doneJ=0;s.rejJ=0;
 P.set('tp',s.X);P.set('rej',s.rej);P.set('lentas',s.lentas);
 const k=s.p99==null?'mute':s.p99<=50?'ok':s.p99<=300?'mid':'fail';P.win('seg',k)}

const palco={
 nodes:[
  {id:'cli',label:'Clientes',x:.1,y:.5},{id:'thr',label:'Threads',x:.36,y:.16},{id:'cpu',label:'CPU',x:.62,y:.16},{id:'prof',label:'Profiler',x:.88,y:.16},
  {id:'fila',label:'Fila',x:.36,y:.5},{id:'pool',label:'Pool BD',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'cap',label:'Capacidade',x:.36,y:.84},{id:'lat',label:'Percentis',x:.62,y:.84}],
 edges:[{from:'cli',to:'fila'},{from:'fila',to:'thr'},{from:'thr',to:'cpu'},{from:'cpu',to:'prof',dash:true},{from:'cpu',to:'pool'},{from:'pool',to:'db'},{from:'db',to:'lat'},{from:'lat',to:'cap'}],
 defaults:{lam:300,cores:4,threads:50,conns:10,otimHot:false,batchN1:false},
 controls:[
  {type:'range',key:'lam',label:'Chegadas (req/s)',min:50,max:1000,step:50},
  {type:'range',key:'cores',label:'vCPUs da aplicação',min:2,max:16,step:2},
  {type:'range',key:'threads',label:'Pool de threads',min:2,max:200,step:2},
  {type:'range',key:'conns',label:'Pool de conexões',min:2,max:80,step:2},
  {type:'toggle',key:'otimHot',label:'Serialização',onTxt:'otimizada (2 ms CPU)',offTxt:'hotspot (6 ms CPU)'},
  {type:'toggle',key:'batchN1',label:'Consulta de itens',onTxt:'em lote (8 ms)',offTxt:'N+1 (100 ms, 4% das req)'}],
 presets:[
  {label:'Dia normal',cfg:{}},
  {label:'Pico de meio-dia',cfg:{lam:600}},
  {label:'Pool de threads mínimo',cfg:{threads:4}},
  {label:'Pool de conexões gigante',cfg:{lam:750,otimHot:true,conns:80}},
  {label:'Black Friday sem plano',cfg:{lam:900}},
  {label:'Tudo otimizado',cfg:{otimHot:true,batchN1:true}}],
 counters:[
  {key:'pc',label:'p50 · p95 · p99',get:P=>P.s.p50==null?'—':ms(P.s.p50)+' · '+ms(P.s.p95)+' · '+ms(P.s.p99),dep:['tp']},
  {key:'tp',label:'Vazão (req/s)'},
  {key:'rhoC',label:'CPU · banco',get:P=>P.s.rho==null?'—':pc(P.s.rho)+' · '+pc(P.s.rhoDb),dep:['tp']},
  {key:'lw',label:'L medido · λ×W',get:P=>P.s.L==null||P.s.media==null?'—':P.s.L.toFixed(1)+' · '+(P.cfg.lam*P.s.media/1000).toFixed(1),dep:['tp']},
  {key:'lentas',label:'Req > 300 ms',tone:'mid'},
  {key:'rej',label:'Rejeitadas (fila cheia)',tone:'fail'}],
 windows:[{key:'seg',label:'p99 por segundo',size:12}],
 legend:[['ok','p99 ≤ 50 ms'],['mid','p99 50–300 ms ou caminho lento'],['fail','p99 > 300 ms ou rejeitada'],['mute','sem dados']],
 configNome:'application.yml + cenário de carga (simulação)',
 init(P){return {rng:20261206,tms:0,nextArr:0,id:0,ativos:[],fila:[],connFila:[],connUso:0,lat:[],done:0,doneJ:0,rej:0,rejJ:0,lentas:0,somaW:0,ult:null,
  prof:{fila:0,hot:0,reg:0,wconn:0,db:0,n1:0},cpuProf:{hot:0,reg:0},jCpu:0,jDb:0,jL:0,jN:0,p50:null,p95:null,p99:null,media:null,rho:null,rhoDb:null,L:null,X:0,seg:0,hist:[],maxDb:0,acc:0}},
 tick(P,dt){const s=P.s;s.acc+=dt*1000;let n=Math.min(400,Math.floor(s.acc));s.acc-=n;if(s.acc>400)s.acc=0;while(n-->0)passo(P);
  P.every('tok',.3,()=>{const L=s.ult;if(L==null)return;const k=L<=50?'ok':L<=300?'mid':'fail';
   P.path(['cli','fila','thr','cpu','pool','db','lat'],k);if(s.rejJ>0)P.send('cli','fila','blocked')})},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cli',{st:'idle',sub:c.lam+' req/s'});
  P.node('fila',{st:s.fila.length>200?'alert':s.fila.length>0?'mid':'idle',sub:s.fila.length+' esperando'});
  P.node('thr',{st:s.ativos.length>=c.threads?'alert':'on',sub:s.ativos.length+'/'+c.threads+' ocupadas'});
  P.node('cpu',{st:(s.rho||0)>.85?'alert':(s.rho||0)>.7?'mid':'on',sub:c.cores+' vCPU · '+pc(s.rho)});
  P.node('prof',{st:'on',sub:c.otimHot?'sem hotspot':'hotspot 67%'});
  P.node('pool',{st:s.connFila.length>20?'alert':s.connUso>=c.conns?'mid':'on',sub:s.connUso+'/'+c.conns+' em uso'});
  P.node('db',{st:s.maxDb>DB_CONTENCAO?'alert':(s.rhoDb||0)>.85?'mid':'on',sub:pc(s.rhoDb)+(s.maxDb>DB_CONTENCAO?' · contenção':'')});
  P.node('lat',{st:s.p99==null?'idle':s.p99<=50?'on':s.p99<=300?'mid':'alert',sub:'p99 '+ms(s.p99)});
  const capCpu=Math.round(c.cores*1000/((c.otimHot?0:4)+2)),capDb=Math.round(DB_CORES*1000/(0.96*5+0.04*(c.batchN1?8:100)));
  P.node('cap',{st:c.lam>Math.min(capCpu,capDb)?'alert':c.lam>.7*Math.min(capCpu,capDb)?'mid':'on',sub:'teto ~'+Math.min(capCpu,capDb)+'/s'})},
 configText(c){const cpu=(c.otimHot?0:4)+2,db=0.96*5+0.04*(c.batchN1?8:100);return [
  '# application.yml (trecho) — simulação didática',
  'server.tomcat.threads.max: '+c.threads,
  'spring.datasource.hikari.maximum-pool-size: '+c.conns,
  'resources.cpu: '+c.cores+'     # vCPUs da aplicação',
  '# perfil de uma requisição GET /extrato (hipotético)',
  'cpu_ms: '+cpu+'   # '+(c.otimHot?'ObjectMapper reutilizado':'regex compilada + ObjectMapper novo por request'),
  'db_ms: 5 (96%) | '+(c.batchN1?'8':'100')+' (4%)  # '+(c.batchN1?'itens em 1 query (IN / join fetch)':'N+1: 20 queries de 5 ms'),
  '# carga',
  'lambda_req_s: '+c.lam,
  '# tetos teóricos (lei da utilização: U = X × S)',
  'teto_cpu = '+c.cores+' × 1000 / '+cpu+' = '+Math.round(c.cores*1000/cpu)+' req/s',
  'teto_banco = '+DB_CORES+' cores × 1000 / '+db.toFixed(2)+' = '+Math.round(DB_CORES*1000/db)+' req/s',
  'banco: contenção acima de '+DB_CONTENCAO+' queries simultâneas'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];if(s.p50==null)return 'Aquecendo: aguarde o primeiro segundo simulado.';
  t.push(`Em ${s.seg}s: p50 <b>${ms(s.p50)}</b>, p95 <b>${ms(s.p95)}</b>, p99 <b>${ms(s.p99)}</b>, média ${ms(s.media)}.`);
  if(s.p99>4*s.p50)t.push('A cauda está longe da mediana: olhe o caminho lento, não a média.');
  t.push(`Vazão <b>${s.X} req/s</b> para ${c.lam} chegando. CPU ${pc(s.rho)}, banco ${pc(s.rhoDb)}.`);
  if(s.X<c.lam*.95)t.push('<b>Saturado</b>: chega mais do que sai, a fila cresce e a latência sobe sem limite.');
  else if((s.rho||0)>.8)t.push('CPU acima de 80%: pequenas rajadas já viram fila (W ≈ S/(1−ρ)).');
  if(s.ativos.length>=c.threads&&(s.rho||0)<.5)t.push('Threads esgotadas com CPU ociosa: o gargalo é o pool, não a máquina.');
  if(s.connFila.length>5)t.push(`${s.connFila.length} requisição(ões) esperando conexão.`);
  if(s.maxDb>DB_CONTENCAO)t.push(`O banco chegou a ${s.maxDb} queries simultâneas: acima de ${DB_CONTENCAO}, a contenção reduz a vazão total.`);
  t.push(`Lei de Little: L medido ${s.L.toFixed(1)} ≈ λ×W = ${(c.lam*s.media/1000).toFixed(1)} (diverge quando o sistema não está estável).`);
  return t.join(' ')}
};

/* flame graph simplificado, atualizado a partir do estado do palco */
function barra(titulo,partes){const tot=partes.reduce((a,p)=>a+p[1],0)||1;
 return `<p class="kicker">${titulo}</p><div style="display:flex;height:30px;border-radius:8px;overflow:hidden;margin:4px 0 6px">`+
  partes.map(p=>`<div title="${p[0]}" style="width:${(p[1]/tot*100).toFixed(1)}%;background:var(--${p[2]});opacity:${p[3]||1}"></div>`).join('')+'</div>'+
  `<p class="muted" style="font-size:13px">`+partes.map(p=>`<span style="display:inline-block;margin-right:10px"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--${p[2]});opacity:${p[3]||1}"></i> ${p[0]} ${Math.round(p[1]/tot*100)}%</span>`).join('')+'</p>'}
function labExtra(el,api){const box=document.createElement('div');el.append(box);
 const draw=()=>{if(!box.isConnected){clearInterval(iv);return}const s=api.palco.s;if(!s||!s.prof)return;const p=s.prof,c=s.cpuProf;
  box.innerHTML='<h3>Profiler do lab (amostragem simulada)</h3>'+
   barra('CPU (on-CPU): onde os núcleos gastam ciclos',[['serialização (regex + ObjectMapper)',c.hot,'red'],['regra de negócio',c.reg,'blue']])+
   barra('Wall-clock: onde a requisição espera',[['fila de threads',p.fila,'mute'],['CPU serialização',p.hot,'red'],['CPU regra',p.reg,'blue'],['espera conexão',p.wconn,'mid'],['query normal',p.db,'blue',.55],['N+1 itens',p.n1,'red',.55]])+
   '<p class="muted" style="font-size:13px">Um profiler de CPU só vê ciclos de CPU; espera por conexão e I/O aparecem no modo wall-clock (ex.: async-profiler -e wall, JFR). Larguras = proporção do tempo amostrado, como num flame graph de um nível.</p>'};
 const iv=setInterval(draw,600);draw()}

const dossie=(itens,matriz,adr)=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'acordeao',intro:'Domínio fictício: GET /extrato de um banco fictício. Números são premissas com conta visível, não benchmark.',itens},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:matriz[0],rows:matriz.slice(1)},
 {tipo:'html',titulo:'Decision Record (ADR curto)',html:adr}]});

window.TEMA={
id:'performance-engineering',titulo:'Performance engineering: percentis, gargalos e capacidade',curto:'Performance',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring, já viu thread pool e JPA). Domínio: endpoint GET /extrato de um banco fictício. O palco é um simulador de filas determinístico: tempos de CPU e banco são hipotéticos e a contenção do banco é uma simplificação. GC e JVM em profundidade ficam no lab JVM por Dentro; índices e EXPLAIN, no lab Performance de Banco.',
palco,labExtra,
inicio:{titulo:'Medir a cauda, achar o gargalo dominante, planejar com folga',
 lead:'Performance não é “deixar rápido”: é saber qual latência o cliente sente (percentis, não média), qual recurso limita a vazão (CPU, threads, conexões, banco), provar com profiling onde o tempo vai e dimensionar a capacidade para o pico com margem. Otimizar o que não é gargalo custa tempo e não muda nada.',
 pontos:[['Por que existe','Sistemas falham sob carga de forma não linear: perto de 100% de utilização a fila explode. Média esconde o 1% que espera segundos — e esse 1% são milhares de clientes.'],
  ['Que problema resolve','Decidir com evidência: o p99 vem de N+1 ou de CPU? Mais threads ou menos conexões? Mais máquina ou corrigir o hotspot?'],
  ['Onde se usa','Antes de picos (Black Friday, 5º dia útil, meio-dia do Pix), em regressões depois de deploy e para custo de nuvem.'],
  ['O que você vai treinar','Ler percentis, aplicar a lei de Little, usar profiling de CPU e wall-clock, dimensionar pools e planejar capacidade com headroom.']]},
labIntro:'O palco simula requisições de 1 em 1 ms. Mude a carga, vCPUs e pools; ligue as correções. Abaixo dos controles há um profiler simulado (CPU e wall-clock) que mostra para onde o tempo vai.',

context:[
 {titulo:'A média está ótima',cfg:{},texto:'GET /extrato: média ~13 ms, p50 ~9 ms. Mas 4% das requisições carregam itens com N+1 e levam >100 ms. O p99 conta essa história; a média não.',olhe:'o contador p50 · p95 · p99 e a cauda.',foco:['lat','db']},
 {titulo:'Pico de meio-dia',cfg:{lam:600},texto:'A carga dobra. A CPU vai a ~90%. Não há erro, mas a fila cresce em rajadas: p50 e p99 sobem antes de qualquer alarme de erro. Latência perto da saturação cresce como S/(1−ρ).',olhe:'CPU perto de 90% e o p99 por segundo ficando violeta/vermelho.',foco:['cpu','fila']},
 {titulo:'Passou do teto',cfg:{lam:750},texto:'Chega mais do que a CPU processa (~666 req/s). A vazão trava no teto e a fila cresce sem limite até rejeitar. Nenhum ajuste de pool resolve um recurso saturado.',olhe:'vazão parada abaixo da chegada e rejeições.',foco:['cpu','cap']},
 {titulo:'O profiler aponta o hotspot',cfg:{lam:600,otimHot:true},texto:'O flame graph mostrou 67% da CPU em serialização (regex compilada e ObjectMapper criado por requisição). Reutilizar os objetos tira 4 ms de CPU: o teto sobe para ~2.000 req/s.',olhe:'CPU caindo para ~30% com a mesma carga.',foco:['prof','cpu']},
 {titulo:'A cauda continua',cfg:{otimHot:true},texto:'Mesmo com CPU folgada, o p99 segue em ~100 ms: a cauda vem do N+1, que é espera de banco — invisível no profiler de CPU. Buscar os itens em lote corta o caminho lento.',olhe:'ligue “em lote” no Lab e veja o p99 cair.',foco:['db','pool']},
 {titulo:'Mais conexões, menos vazão',cfg:{lam:750,otimHot:true,conns:80},texto:'Com o banco perto do limite, um pool de 80 conexões deixa entrar dezenas de queries simultâneas: a contenção derruba a vazão do banco e a fila explode. Pool menor protege o banco.',olhe:'o banco em “contenção” e as rejeições.',foco:['pool','db']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Percentis e cauda','<p>p50 é a mediana; p99 é o valor que 99% das requisições não ultrapassam. Com 20 mil req/min, o 1% acima do p99 são 200 clientes por minuto.</p><p class="muted">Percentis não se somam nem se tiram média entre instâncias: agregue histogramas (HdrHistogram, buckets do Prometheus) e calcule o percentil do total.</p>'],
  ['Tail at scale','<p>Se uma página faz fan-out para 100 serviços e cada um tem 1% de chance de ser lento, 1 − 0,99¹⁰⁰ ≈ 63% das páginas ficam lentas (Dean e Barroso, 2013). A cauda de cada dependência vira a mediana do agregado.</p>'],
  ['Lei de Little','<p><b>L = λ × W</b>: itens no sistema = taxa de chegada × tempo médio no sistema. Vale para qualquer sistema estável. Ex.: 300 req/s × 13 ms ≈ 3,9 requisições em voo → um pool de 50 threads está longe do limite.</p>'],
  ['Utilização e fila','<p>Lei da utilização: U = X × S (vazão × tempo de serviço). Perto de 100%, a espera cresce como S/(1−ρ) em modelos simples: em 50% espera ≈ S; em 90%, ≈ 9S; em 99%, ≈ 99S. Por isso se planeja com folga (ex.: ρ ≤ 70% no pico).</p>'],
  ['Profiling','<p><b>On-CPU</b> (amostra pilhas que estão executando) acha hotspots de cálculo. <b>Wall-clock</b> inclui espera (locks, I/O, pool). <b>Alocação</b> acha pressão de GC. Na JVM: JFR (embutido) e async-profiler. Flame graph: largura = proporção de amostras; eixo X não é tempo.</p>'],
  ['Pools','<p>Thread pool limita concorrência na aplicação; pool de conexões limita concorrência no banco. Pool maior só ajuda se o recurso por trás tem capacidade ociosa. Ponto de partida citado pelo HikariCP (wiki do PostgreSQL): conexões ≈ núcleos do banco × 2 + discos efetivos — depois meça.</p>'],
  ['Medir certo','<p>Gerador de carga em malha fechada sofre de <b>coordinated omission</b>: quando o servidor trava, o gerador para de enviar e o p99 parece bom. Use carga em malha aberta com taxa fixa (wrk2, k6 com arrival-rate, Gatling open model).</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Otimizar código (hotspot achado no profiler)','Profiler mostra função dominante em CPU ou alocação','Sem medição; função que não aparece no perfil','Ganho permanente e barato em nuvem; tempo de engenharia e risco de regressão'],
   ['Escalar horizontal/vertical (mais vCPU, réplicas)','Gargalo é CPU já eficiente; prazo curto para o pico','Gargalo no banco ou num lock: mais réplicas pioram a contenção','Rápido e reversível; custo recorrente e esconde ineficiência'],
   ['Ajustar pools (threads, conexões)','Recurso ocioso enquanto requisições esperam no pool','Recurso por trás saturado: pool maior só aumenta fila e contenção','Barato; pode deslocar o gargalo para outro lugar'],
   ['Corrigir padrão de acesso (N+1, lote, cache)','Cauda dominada por espera de I/O repetida','Consulta já é única e indexada','Corta a cauda; exige mudança de consulta e teste de regressão'],
   ['Não otimizar','p99 dentro do SLO com headroom no pico projetado','—','Zero custo; reavaliar quando a carga ou o SLO mudarem']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Otimizar o que não é gargalo','<p>Reduzir CPU com o banco saturado não muda a vazão. Detecção: compare utilização de cada recurso; o gargalo é o que está perto de 100% ou com fila. Recuperação: profiling wall-clock e USE method (Utilization, Saturation, Errors) por recurso.</p>'],
   ['Colapso por contenção','<p>Mais concorrência que o recurso suporta (locks, latches, troca de contexto) reduz a vazão total — escalabilidade retrógrada (Universal Scalability Law). Mitigação: limitar concorrência (pool menor, bulkhead) e rejeitar cedo.</p>'],
   ['Fila sem limite','<p>Fila infinita transforma sobrecarga em latência infinita e memória esgotada. Fila limitada + rejeição rápida (429/503) protege quem já está dentro.</p>'],
   ['Custo operacional','<p>Testes de carga em ambiente representativo, histogramas em produção, perfis contínuos (JFR sempre ligado tem overhead baixo) e revisão de capacidade antes de cada pico.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'p99 de 110 ms, SLO de p99 ≤ 50 ms. CPU em 45%, banco em 40%. Profiler wall-clock: 70% da cauda em “consulta de itens”.',itens:[
   ['Dobrar as vCPUs','Inadequada','CPU não é o gargalo; a cauda é espera de banco.'],
   ['Buscar itens em lote (corrigir N+1)','Adequada','Ataca diretamente o que domina a cauda.'],
   ['Aumentar pool de conexões para 80','Inadequada','Não há espera por conexão; mais conexões só aumentam a contenção em pico.'],
   ['Cache do extrato por 5 min','Depende','Corta latência, mas extrato precisa refletir transações recentes: exige regra de invalidação (lab de Cache).']]}]},
 dossie([
  ['Problem Statement','<p>GET /extrato precisa atender o pico de Black Friday com p99 ≤ 50 ms e sem rejeições.</p>'],
  ['Requirements','<p><b>Funcionais:</b> listar lançamentos com itens. <b>Não funcionais:</b> p99 ≤ 50 ms, p50 ≤ 20 ms, 900 req/s no pico, CPU ≤ 70% e banco ≤ 70% no pico.</p>'],
  ['Constraints','<p>Banco compartilhado com 8 núcleos (não escala no curto prazo); aplicação em 4 vCPU hoje.</p>'],
  ['Capacity Estimation','<p>CPU: 6 ms/req × 900 req/s = 5,4 vCPU → com 4 vCPU, ρ = 135% (saturado). Corrigido (2 ms): 1,8 vCPU → ρ = 45%. Banco: 0,96×5 + 0,04×100 = 8,8 ms/req × 900 = 7,9 núcleos de 8 → 99%. Com lote: 0,96×5 + 0,04×8 = 5,12 ms × 900 = 4,6 núcleos → 58%. Little: 900 × ~0,01 s ≈ 9 em voo → 50 threads sobram.</p>'],
  ['Architecture','<p>Spring MVC (Tomcat threads) → serviço → JPA/Hikari → banco. Histogramas Micrometer por rota; JFR contínuo.</p>'],
  ['Communication','<p>Síncrono (cliente espera o extrato). Assíncrono não se aplica à leitura; caberia para exportar extrato em PDF.</p>'],
  ['Data Strategy','<p>Uma consulta com itens em lote (IN ou join fetch paginado); índice por conta e data (lab Performance de Banco).</p>'],
  ['Failure Analysis','<p>Banco lento → pool esgota → threads presas: timeout de query menor que o do cliente, fila limitada, rejeição rápida (lab de Resiliência).</p>'],
  ['Scalability','<p>Aplicação escala horizontal; o banco não: limite de conexões totais = réplicas × pool. 6 réplicas × 80 = 480 conexões num banco de 8 núcleos é receita de contenção.</p>'],
  ['Security','<p>Teste de carga com dados sintéticos; perfis e heap dumps podem conter dados pessoais: armazenar com acesso restrito.</p>']],
  [['Opção','p99 no pico','Custo mensal','Esforço','Risco'],['+4 vCPU','Saturado no banco','Alto','Baixo','Não resolve'],['Corrigir hotspot','CPU ok, banco 99%','Nenhum','Médio','Banco no limite'],['Hotspot + lote','≤ 50 ms','Nenhum','Médio','Regressão de consulta'],['Cache de extrato','Baixo','Médio','Médio','Dado velho']],
  '<p><b>Contexto:</b> pico projetado de 900 req/s; CPU e banco saturariam. <b>Decisão:</b> corrigir serialização e N+1 antes de comprar máquina; pool de conexões fixo em 16 por réplica. <b>Consequências:</b> teste de regressão de consulta e de serialização. <b>Rejeitada:</b> escalar vCPU (banco continua gargalo).</p>'),
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Latência × vazão','Latência é quanto uma requisição espera; vazão é quantas saem por segundo. Dá para ter vazão alta com latência ruim (fila longa).'],
  ['Média × percentil','Média é distorcida pela cauda e esconde a distribuição; percentil mostra o que uma fração dos clientes sente.'],
  ['Utilização × saturação','Utilização é quanto do tempo o recurso está ocupado; saturação é trabalho esperando (fila).'],
  ['Profiler de CPU × wall-clock','CPU mostra onde se calcula; wall-clock mostra onde se espera.'],
  ['Teste de carga × teste de estresse','Carga valida o pico esperado; estresse acha o ponto de quebra e como o sistema degrada.']]}],

passosCfg:{},
passos:[
 {titulo:'Investigação guiada (USE + profiling)',intro:'Do sintoma (p99 alto) ao gargalo dominante.',passos:[
  {t:'Sintoma no percentil',d:'Dashboard mostra p99 de 110 ms com SLO de 50 ms. Primeiro confirme com histograma, não com média.',foco:['lat'],caminho:['db','lat'],tipo:'mid',code:'histogram_quantile(0.99,\n  sum by (le) (rate(http_server_requests_seconds_bucket{uri="/extrato"}[5m])))'},
  {t:'Utilização de cada recurso',d:'USE method: CPU 45%, banco 40%, threads 5/50, conexões 4/10. Nada saturado: a cauda não é fila.',foco:['cpu','db','thr','pool']},
  {t:'Profiler de CPU',d:'Flame graph on-CPU: 67% em serialização. Mas a CPU não é o gargalo agora; anote para o pico.',foco:['prof','cpu'],caminho:['cpu','prof'],code:'# async-profiler, 30 s, modo CPU\nasprof -d 30 -e cpu -f cpu.html <pid>\n# JFR contínuo\njava -XX:StartFlightRecording=filename=rec.jfr,settings=profile ...'},
  {t:'Profiler wall-clock',d:'Modo wall mostra 70% do tempo das requisições lentas em “consulta de itens” — 20 queries por requisição.',foco:['db','pool'],caminho:['pool','db'],tipo:'fail',code:'asprof -d 30 -e wall -t -f wall.html <pid>\n# SQL log: 1 select de lançamentos + 20 selects de itens'},
  {t:'Corrigir e medir de novo',d:'Itens em lote: o p99 cai abaixo de 50 ms. Sem medir depois, não há otimização: há opinião.',foco:['lat'],tipo:'ok',estado:['p99 ~105 ms','p99 < 50 ms'],code:'@Query("select l from Lancamento l left join fetch l.itens where l.conta = :conta and l.data between :de and :ate")'}]},
 {titulo:'Planejamento de capacidade',passos:[
  {t:'Projetar o pico',d:'Histórico: pico = 3× a média do dia. Black Friday projetada: 900 req/s.',foco:['cli']},
  {t:'Custo por requisição',d:'Medido em teste de carga: CPU 6 ms, banco 8,8 ms médio. Isso dá o teto de cada recurso.',foco:['cpu','db','cap']},
  {t:'Comparar com a folga',d:'Meta ρ ≤ 70%. CPU precisaria de 7,7 vCPU; banco precisaria de 11,3 núcleos (não existem). Banco é a restrição dura.',foco:['cap'],tipo:'fail'},
  {t:'Escolher a alavanca',d:'Banco não escala: reduzir custo por requisição (lote). CPU: corrigir hotspot ou escalar. Confirmar com teste de carga em malha aberta.',foco:['db','cpu'],code:'# k6 — taxa fixa (malha aberta), evita coordinated omission\nexport const options = { scenarios: { pico: {\n  executor: "constant-arrival-rate", rate: 900, timeUnit: "1s",\n  duration: "10m", preAllocatedVUs: 200 } } };'}]}],

cenarios:[
 Q('Dia normal (300 req/s). A média é ~14 ms. Quanto vale o p99?',['~15 ms','~100 ms ou mais','~30 ms'],1,
  '4% das requisições fazem N+1 e levam ~100 ms. Como 4% > 1%, o p99 cai dentro do caminho lento.',
  {titulo:'Média enganosa',situacao:'Carga normal, sem correções.',skill:'percentis',setup:{},rotulo:'dia normal',ate:P=>P.s.seg>=3,tempo:6,
   resultado:P=>`Média ${ms(P.s.media)}, p50 ${ms(P.s.p50)}, p99 ${ms(P.s.p99)}.`,erros:['Reportar SLA pela média.','Tirar média de p99 de várias instâncias.']}),
 Q('A carga vai a 600 req/s (CPU ~90%). O que acontece primeiro?',['Erros 500','A latência sobe (fila em rajadas) sem nenhum erro','Nada muda até 100% de CPU'],1,
  'Sem saturar, rajadas de chegada formam fila: quem chega numa rajada espera. Latência é o primeiro sintoma; erro vem muito depois.',
  {titulo:'Perto da saturação',situacao:'Pico de meio-dia: 600 req/s com 4 vCPU e hotspot.',skill:'capacidade',antes:{},setup:{lam:600},rotulo:'600 req/s',ate:P=>P.s.seg>=4,tempo:8,
   resultado:P=>`CPU ${pc(P.s.rho)}; p50 ${ms(P.s.p50)}, p99 ${ms(P.s.p99)}.`,erros:['Achar que 90% de CPU é “uso eficiente”.','Esperar erro para agir.']}),
 Q('Pool de threads 4, 300 req/s. A CPU estará…',['Saturada','Ociosa enquanto requisições esperam na fila','Igual ao normal'],1,
  'Little: precisa de ~4–5 requisições em voo em média, mais em rajadas. Com 4 threads, a fila cresce com CPU sobrando.',
  {titulo:'Pool de threads mínimo',situacao:'Tomcat com 4 threads.',skill:'little',setup:{threads:4},rotulo:'4 threads',ate:P=>P.s.seg>=4,tempo:8,
   resultado:P=>`CPU ${pc(P.s.rho)}; fila ${P.s.fila.length}; p99 ${ms(P.s.p99)}.`,erros:['Olhar só CPU para decidir se está saturado.','Aumentar vCPU quando o limite é o pool.']}),
 Q('750 req/s, CPU corrigida, pool de conexões 80. E se fosse 16?',['80 é melhor: mais paralelismo','16 é melhor: limita a contenção no banco','Tanto faz'],1,
  'Com o banco perto do limite, 80 conexões deixam dezenas de queries concorrerem; a contenção reduz a vazão total e a fila explode.',
  {titulo:'Pool gigante',situacao:'Banco de 8 núcleos perto do limite; pool de 80.',skill:'pools',setup:{lam:750,otimHot:true,conns:80},rotulo:'pool 80',ate:P=>P.s.seg>=6,tempo:10,
   resultado:P=>`Vazão ${P.s.X}/s; banco chegou a ${P.s.maxDb} queries simultâneas; p99 ${ms(P.s.p99)}; rejeitadas ${P.s.rej}.`,erros:['Aumentar pool sempre que houver espera.','Esquecer que réplicas multiplicam o pool total.']}),
 Q('300 req/s; você corrige só o hotspot de serialização. O p99…',['Cai para ~15 ms','Quase não muda: a cauda é N+1','Piora'],1,
  'O hotspot é CPU, mas a CPU não estava saturada; a cauda é espera de banco no caminho de 4%.',
  {titulo:'Otimizar o que não é gargalo',situacao:'Hotspot corrigido, N+1 não.',skill:'profiling',antes:{},setup:{otimHot:true},rotulo:'só hotspot',ate:P=>P.s.seg>=3,tempo:6,
   resultado:P=>`p50 ${ms(P.s.p50)}, p99 ${ms(P.s.p99)}; CPU ${pc(P.s.rho)}.`,erros:['Otimizar pelo profiler de CPU quando a espera é I/O.','Não medir depois da mudança.']}),
 Q('Black Friday: 900 req/s sem nenhuma preparação. O que o palco mostra?',['Latência alta mas estável','Vazão trava no teto, fila enche e rejeita','Autoscaling resolve'],1,
  'Chegada > teto de CPU (~666) e banco (~910): sistema instável, latência cresce até a fila cheia, depois rejeita.',
  {titulo:'Pico sem plano',situacao:'900 req/s, 4 vCPU, hotspot e N+1.',skill:'capacidade',setup:{lam:900},rotulo:'900 req/s',ate:P=>P.s.rej>0,tempo:10,
   resultado:P=>`Vazão ${P.s.X}/s para 900 chegando; rejeitadas ${P.s.rej}; p99 ${ms(P.s.p99)}.`,erros:['Planejar pela média do dia.','Confiar em autoscaling para um gargalo no banco.']}),
 Q('Com 300 req/s e W médio ~13 ms, quantas requisições estão no sistema em média?',['~4','~40','~300'],0,
  'L = λW = 300 × 0,013 ≈ 3,9. O contador “L medido · λ×W” confirma.',
  {titulo:'Lei de Little ao vivo',situacao:'Carga normal.',skill:'little',setup:{},rotulo:'Little',ate:P=>P.s.seg>=3,tempo:6,
   resultado:P=>`L medido ${P.s.L.toFixed(1)}; λ×W ${(300*P.s.media/1000).toFixed(1)}.`,erros:['Dimensionar pool por “quanto mais, melhor”.','Aplicar Little com o sistema instável (fila crescendo).']})],

skills:[
 {id:'percentis',nome:'Percentis e tail latency',curto:'Percentis',
  main:Q('Dia normal: qual número representa o que o pior 1% sente?',['Média','p50','p99'],2,'p99: 99% estão abaixo dele.',{setup:{},rotulo:'normal',ate:P=>P.s.seg>=3,tempo:6,resultado:P=>`p99 ${ms(P.s.p99)} vs média ${ms(P.s.media)}.`}),
  nar:Q('Duas instâncias com p99 de 20 e 200 ms. O p99 global é…',['110 ms','Não dá para saber sem juntar os histogramas','200 ms'],1,'Percentil não se tira média.'),
  devil:Q('Só 1% é lento; vale o esforço?',['Não','Sim: em 20 mil req/min são 200 clientes por minuto, e com fan-out a cauda vira mediana','Só se for cliente VIP'],1,'Tail at scale.'),
  explica:'Use histogramas e percentis (p50, p95, p99, p99,9). A cauda costuma vir de caminhos específicos (N+1, GC, lock, retry). Agregue histogramas, nunca percentis.',
  reteste:Q('Fan-out para 50 serviços, cada um lento em 2% das vezes. Fração de páginas lentas?',['2%','~64%','100%'],1,'1 − 0,98⁵⁰ ≈ 64%.'),
  tarefa:{texto:'Com 300 req/s, leve o <b>p99 a ≤ 50 ms</b> e o <b>p50 a ≤ 20 ms</b>, medidos em pelo menos <b>1.000 requisições</b>.',setup:{},restricao:c=>c.lam>=300,
   check:P=>P.s.done>=1000&&P.s.seg>=4&&P.s.p99!=null&&P.s.p99<=50&&P.s.p50<=20,dica:'O profiler wall-clock aponta o caminho que vira cauda. Reinicie o palco depois da mudança.',ok:'Cauda cortada na causa: a consulta de itens em lote.'}},
 {id:'little',nome:'Lei de Little e pools de threads',curto:'Little',
  main:Q('4 threads, 300 req/s. Onde está o gargalo?',['CPU','Pool de threads','Banco'],1,'CPU ociosa e fila crescendo.',{setup:{threads:4},rotulo:'4 threads',ate:P=>P.s.seg>=4,tempo:8,resultado:P=>`CPU ${pc(P.s.rho)}, fila ${P.s.fila.length}.`}),
  nar:Q('L = λW. Com 500 req/s e W = 20 ms, L =',['10','25','100'],0,'500 × 0,02 = 10.'),
  devil:Q('Então 200 threads é sempre mais seguro que 50?',['Sim','Não: threads extras só ajudam se houver recurso ocioso; com dependência lenta viram mais requisições presas e memória','Sim, threads são grátis'],1,'Concorrência deve refletir a capacidade do que está atrás.'),
  explica:'Lei de Little: L = λW em regime estável. Pool de threads deve cobrir L no pico com margem para rajadas. Sinal de pool subdimensionado: fila crescendo com CPU e banco ociosos.',
  reteste:Q('W passou de 15 para 150 ms por causa de uma dependência lenta, λ igual. Threads ocupadas…',['Iguais','Multiplicam por 10','Caem'],1,'L cresce com W: dependência lenta esgota pools (por isso timeouts).'),
  tarefa:{texto:'Com 300 req/s, faça a <b>fila zerar</b> e o <b>p99 ≤ 150 ms</b>, usando no máximo <b>64 threads</b>.',setup:{threads:4},restricao:c=>c.threads<=64&&c.lam>=300,
   check:P=>P.s.seg>=4&&P.s.fila.length===0&&P.s.p99!=null&&P.s.p99<=150&&P.s.rej===0,dica:'Estime L = λ×W e dê margem para rajadas. Reinicie o palco depois.',ok:'Pool cobre L com folga; a fila desaparece.'}},
 {id:'profiling',nome:'Profiling e flame graphs',curto:'Profiling',
  main:Q('600 req/s, CPU ~90%. O profiler de CPU mostra 67% em serialização. O que fazer?',['Mais threads','Eliminar o hotspot','Mais conexões'],1,'O recurso saturado é CPU e o hotspot é dono da maior parte dela.',{setup:{lam:600},rotulo:'CPU 90%',ate:P=>P.s.seg>=3,tempo:6,resultado:P=>`CPU ${pc(P.s.rho)}.`}),
  nar:Q('No flame graph, a largura de uma caixa representa…',['Tempo cronológico','Proporção de amostras naquela pilha','Número de chamadas'],1,'Eixo X não é tempo.'),
  devil:Q('O profiler de CPU não mostra a consulta de itens; então ela não importa, certo?',['Certo','Errado: espera de I/O não usa CPU; use modo wall-clock','Certo se o banco for rápido'],1,'Cada modo enxerga uma coisa.'),
  explica:'CPU (on-CPU), wall-clock (inclui esperas), alocação (pressão de GC), lock (contenção). Ferramentas JVM: JFR e async-profiler. Prove o gargalo antes de otimizar e meça depois.',
  reteste:Q('Latência alta, CPU 20%, flame graph de CPU “normal”. Próximo passo?',['Otimizar o código mais largo','Perfil wall-clock / lock','Mais vCPU'],1,'A requisição está esperando, não calculando.'),
  tarefa:{texto:'Com <b>600 req/s</b> e <b>no máximo 4 vCPU</b>, deixe a <b>CPU ≤ 50%</b> e o <b>p95 ≤ 25 ms</b>.',setup:{lam:600},restricao:c=>c.cores<=4&&c.lam>=600,
   check:P=>P.s.seg>=4&&P.s.rho!=null&&P.s.rho<=.5&&P.s.p95<=25,dica:'Sem comprar máquina: o que o flame graph de CPU mostra como mais largo? Reinicie o palco.',ok:'Hotspot eliminado: a mesma máquina atende com folga.'}},
 {id:'pools',nome:'Pool de conexões e contenção',curto:'Pools',
  main:Q('750 req/s, pool de 80. O banco…',['Atende mais','Entra em contenção e a vazão cai','Fica ocioso'],1,'Concorrência acima do que o banco aguenta reduz a vazão.',{setup:{lam:750,otimHot:true,conns:80},rotulo:'pool 80',ate:P=>P.s.seg>=6,tempo:10,resultado:P=>`Banco com até ${P.s.maxDb} queries simultâneas; rejeitadas ${P.s.rej}.`}),
  nar:Q('Sinal de pool de conexões pequeno demais?',['Banco a 100%','Requisições esperando conexão com o banco ocioso','CPU da aplicação a 100%'],1,'Espera no pool + banco folgado.'),
  devil:Q('10 réplicas com pool 50: tudo bem, cada uma é pequena.',['Tudo bem','São 500 conexões no banco: some os pools de todas as réplicas','Tudo bem com HikariCP'],1,'Capacidade do banco é compartilhada.'),
  explica:'Pool de conexões deve proteger o banco: poucas dezenas por banco, não por réplica. Espera por conexão com banco ocioso → pool pequeno; banco saturado → reduza custo das queries ou concorrência, não aumente o pool.',
  reteste:Q('Ponto de partida comum para pool (wiki do PostgreSQL, citado pelo HikariCP)?',['núcleos do banco × 2 + discos','threads da aplicação','100'],0,'Depois meça.'),
  tarefa:{texto:'Com <b>750 req/s</b> e o N+1 ainda presente, chegue a <b>zero rejeições</b> e <b>p99 ≤ 300 ms</b> por 8 s.',setup:{lam:750,otimHot:true,conns:80},restricao:c=>c.lam>=750&&!c.batchN1,
   check:P=>P.s.seg>=8&&P.s.rej===0&&P.s.p99!=null&&P.s.p99<=300,dica:'O banco tem 8 núcleos e começa a degradar acima de 16 queries simultâneas. Reinicie o palco depois.',ok:'Concorrência limitada protege a vazão do banco.'}},
 {id:'capacidade',nome:'Saturação e capacity planning',curto:'Capacidade',
  main:Q('900 req/s sem preparação. Primeiro sinal grave?',['p50 sobe 1 ms','Vazão trava abaixo da chegada e a fila cresce','CPU a 50%'],1,'Instável: chega mais do que sai.',{setup:{lam:900},rotulo:'900',ate:P=>P.s.seg>=4,tempo:8,resultado:P=>`Vazão ${P.s.X}/s.`}),
  nar:Q('Por que planejar o pico com ρ ≤ 70% e não 95%?',['Economia','Perto de 100% a espera cresce como 1/(1−ρ): rajadas viram cauda','Regra do fornecedor'],1,'Headroom absorve rajadas e falha de uma réplica.'),
  devil:Q('Autoscaling resolve qualquer pico.',['Sim','Não: leva minutos para subir e não escala o banco compartilhado','Sim, com HPA'],1,'Autoscaling é para a parte que escala, e com antecedência.'),
  explica:'Teto de cada recurso = capacidade / custo por requisição (U = X·S). Gargalo = menor teto. Planeje o pico projetado com folga (ex.: 70%), inclua perda de uma réplica (N+1) e valide com teste de carga em malha aberta.',
  reteste:Q('CPU 6 ms/req, 8 vCPU. Teto teórico?',['~1.333 req/s','~800','~6.000'],0,'8 × 1000 / 6.'),
  tarefa:{texto:'Pico de <b>600 req/s</b>, sem mexer no código: deixe a <b>CPU ≤ 70%</b> e o <b>p99 ≤ 150 ms</b>.',setup:{lam:600},restricao:c=>c.lam>=600&&!c.otimHot&&!c.batchN1,
   check:P=>P.s.seg>=4&&P.s.rho!=null&&P.s.rho<=.7&&P.s.p99<=150,dica:'Calcule quantas vCPUs mantêm 6 ms × 600 req/s abaixo de 70%. Reinicie o palco.',ok:'Capacidade comprada com conta: 3,6 vCPU de trabalho em ≥ 6 vCPU.'}}],

diagnostico:[
 Q('Para SLO de latência, o melhor número é…',['Média','Percentil (p95/p99) de histograma','Máximo','Não sei'],1,'',{skill:'percentis'}),
 Q('L = λW. 200 req/s, W = 50 ms. L =',['4','10','250','Não sei'],1,'',{skill:'little'}),
 Q('Latência alta com CPU em 15%. Qual perfil usar?',['CPU','Wall-clock / lock','Nenhum','Não sei'],1,'',{skill:'profiling'}),
 Q('Banco saturado. Aumentar o pool de conexões…',['Resolve','Tende a piorar por contenção','Não sei'],1,'',{skill:'pools'}),
 Q('Por que deixar folga de capacidade no pico?',['Exigência legal','Fila cresce não linearmente perto de 100%','Custo','Não sei'],1,'',{skill:'capacidade'})],

final:{pergunta:Q('Black Friday: 900 req/s, 4 threads, pool de 80 conexões, hotspot e N+1. Primeira pergunta a responder?',['Quantas vCPUs comprar','Qual é o teto de cada recurso e qual é o menor (gargalo dominante)','Qual GC usar','Quantas threads colocar'],1,'Sem saber o gargalo, cada ajuste é chute.',
  {setup:{lam:900,threads:4,conns:80},rotulo:'pré-pico',tempo:4}),
 tarefa:{texto:'Atenda <b>900 req/s</b> com <b>p99 ≤ 50 ms</b>, <b>CPU ≤ 70%</b>, <b>banco ≤ 70%</b> e <b>zero rejeições</b>, com <b>no máximo 8 vCPU</b> e <b>pool de conexões ≤ 24</b>. Ajuste e reinicie o palco.',
  setup:{lam:900,threads:4,conns:80},restricao:c=>c.lam>=900&&c.cores<=8&&c.conns<=24,
  check:P=>P.s.seg>=5&&P.s.rej===0&&P.s.p99!=null&&P.s.p99<=50&&P.s.rho<=.7&&P.s.rhoDb<=.7,
  dica:'Calcule o teto do banco: ele não escala. Depois CPU, threads (Little) e conexões.',ok:'Gargalo do banco atacado na causa, CPU com folga, pools dimensionados por conta.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos, domínio fictício)',blocos:[{tipo:'percurso',itens:[
  {nome:'Case 1 — Regressão após deploy',passos:[{fase:'Sintoma',d:'p99 de /extrato foi de 40 para 180 ms após release; média subiu só 3 ms.'},{fase:'Investigação',d:'Diff de flame graph (antes × depois): nova validação compila regex por requisição.'},{fase:'Correção',d:'Pattern estático; teste de performance no pipeline compara p99 com baseline.'}],fim:'Cauda voltou ao normal; regressão vira teste.',risco:'Teste de performance em ambiente ruidoso gera falso alarme: use limites com margem.'},
  {nome:'Case 2 — Pool de conexões em escala',passos:[{fase:'Contexto',d:'Serviço escalou de 4 para 20 réplicas no pico, cada uma com pool 50.'},{fase:'Efeito',d:'1.000 conexões no banco; latência de todos os serviços que o compartilham subiu.'},{fase:'Decisão',d:'Pool 10 por réplica, limite total monitorado, fila e rejeição na aplicação.'}],fim:'Banco estável; picos viram 503 rápidos em vez de lentidão generalizada.',risco:'Pool pequeno demais com consultas lentas: corrija as consultas primeiro.'},
  {nome:'Case 3 — Capacidade para o 5º dia útil',passos:[{fase:'Dados',d:'Pico histórico 3× a média; crescimento de 20% ao ano.'},{fase:'Conta',d:'Pico projetado × custo medido por requisição por recurso; folga 30% e perda de 1 réplica.'},{fase:'Validação',d:'Teste de carga em malha aberta com 120% do pico projetado; observa p99, rejeições e saturação.'}],fim:'Decisão de compra baseada em teto medido, não em intuição.',risco:'Ambiente de teste com dados pequenos: índices e caches enganam.'}]}]},
 {tipo:'html',titulo:'Fontes (consultadas em dez/2026)',html:'<ul><li>J. D. C. Little, “A Proof for the Queuing Formula: L = λW”, Operations Research, 1961.</li><li>J. Dean e L. A. Barroso, “The Tail at Scale”, Communications of the ACM, 2013.</li><li>B. Gregg: Flame Graphs e USE Method (brendangregg.com).</li><li>async-profiler (modos cpu, alloc, lock, wall) e JDK Flight Recorder.</li><li>HikariCP wiki, “About Pool Sizing” (fórmula da wiki do PostgreSQL).</li><li>G. Tene, coordinated omission (HdrHistogram, wrk2).</li><li>N. Gunther, Universal Scalability Law.</li></ul><p class="muted">Tempos de CPU e banco do palco, o limite de contenção de 16 queries e o fator 4% de N+1 são hipotéticos.</p>'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Medir:</b> histogramas → percentis → SLO de latência (lab SRE e SLO).','<b>Modelar:</b> lei de Little, U = X·S, fila perto da saturação.','<b>Localizar:</b> USE por recurso → profiling CPU / wall / alocação / lock → flame graph.','<b>Agir:</b> código (hotspot), acesso a dados (N+1, lote — lab Performance de Banco), pools (threads, conexões), escala (lab Cloud Native).','<b>Proteger:</b> fila limitada, timeouts, load shedding (lab Resiliência).','<b>Próximo:</b> CI/CD e deploy seguro (teste de performance no pipeline, canary).']}]
};
})();
