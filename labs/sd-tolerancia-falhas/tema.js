/* Tema: Tolerância a falhas e alta disponibilidade (System Design · parte 2). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const DOSSIE=d=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'html',titulo:'Problem Statement',html:d.problema},
 {tipo:'tabela',titulo:'Requirements',head:['Tipo','Requisito'],rows:d.req},
 {tipo:'lista',titulo:'Constraints',itens:d.restr},
 {tipo:'tabela',titulo:'Capacity Estimation',head:['Grandeza','Premissa','Conta','Resultado'],rows:d.cap,nota:'Premissas hipotéticas de um banco fictício, com a conta à vista. Não são benchmarks.'},
 {tipo:'html',titulo:'Architecture',html:d.arq},
 {tipo:'tabela',titulo:'Communication',head:['Interação','Estilo','Por quê'],rows:d.com},
 {tipo:'tabela',titulo:'Data Strategy',head:['Dado','Onde e como','Consistência exigida'],rows:d.dados},
 {tipo:'acordeao',titulo:'Failure Analysis',itens:d.falhas},
 {tipo:'lista',titulo:'Scalability',itens:d.esc},
 {tipo:'lista',titulo:'Security',itens:d.seg},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:d.tmHead,rows:d.tm},
 {tipo:'html',titulo:'Decision Record (ADR)',html:d.adr}]});

/* ---------- simulação ----------
   Modelo de fluxo (não de requisições individuais): a cada 0,5 s simulado calcula carga oferecida, capacidade e
   taxa de sucesso dos fluxos crítico (Pix: 1/3 da demanda, precisa do BD primário) e não crítico (extrato e
   recomendações: 2/3, lê de réplica/cache). A zona A (onde está o BD primário) cai em t = 4 s se “Derrubar zona A”.
   Regras didáticas (hipóteses do lab, não medições):
   - utilização > 130% num pool compartilhado sem load shedding = colapso por congestionamento: só metade do que caberia conclui;
   - requisição crítica esperando BD fora do ar segura a thread até o timeout: custa 3× a capacidade normal;
   - cada falha gera “tentativas” extras = falhas × retries (no máximo retries × demanda) (com retry budget: no máximo 10% da demanda);
   - bulkhead reserva 35% da capacidade para o fluxo crítico; degradação serve o não crítico de cache a 40% do custo. */
const QUEDA=4,DEM=90;
function passo(P){const c=P.cfg,s=P.s,t=P.t;const down=c.derrubar&&t>=QUEDA;
 if(down&&s.tQueda==null){s.tQueda=t;P.log('zona-caiu',{zona:'A'});P.flash('za','alert');
  if(!c.replSync){const perd=Math.round(DEM/3*1);P.count('perdas',perd);P.log('rpo',{perdidas:perd})}}
 // capacidade
 let C,zonas;
 if(c.aa){zonas=down?['zb','zc']:['za','zb','zc'];C=zonas.length*c.cap}
 else{const assume=(c.failoverAuto?3:30)+6;if(!down){zonas=['za'];C=3*c.cap}else if(t-s.tQueda>=assume){zonas=['zb'];C=3*c.cap}else{zonas=[];C=0}}
 const dbDown=down&&t-s.tQueda<(c.failoverAuto?3:30);s.dbDown=dbDown;s.zonas=zonas;
 const Dc=DEM/3,Dn=DEM*2/3*(c.degradar?.4:1);
 let extra=Math.min(s.falhas,DEM)*c.retry;if(c.budget)extra=Math.min(extra,.1*(Dc+Dn));
 const fc=s.falhasC/(s.falhas||1);const Lc=Dc+extra*(s.falhas?fc:0),Ln=Dn+extra*(s.falhas?1-fc:0);
 const custoC=dbDown&&!c.bulkhead?3:1;let sc,sn,col=false;
 const g=(cap,load)=>{if(load<=0)return 1;const u=load/cap;if(!(cap>0))return 0;if(u<=1)return 1;if(u>1.3){col=true;return .5/u}return 1/u};
 if(C<=0){sc=0;sn=0}
 else if(c.shedding){const adm=.9*C;const usoC=Lc*custoC;sc=dbDown?0:Math.min(1,adm/usoC);sn=Math.max(0,Math.min(1,(adm-Math.min(usoC,adm))/Ln))}
 else if(c.bulkhead){sc=dbDown?0:g(.35*C,Lc);sn=g(.65*C,Ln)}
 else{const gg=g(C,Lc*custoC+Ln);sc=dbDown?0:gg;sn=gg}
 s.sc=sc;s.sn=sn;s.amp=(Lc+Ln)/(Dc+Dn);s.falhasC=(1-sc)*Lc;s.falhas=s.falhasC+(1-sn)*Ln;s.col=col;
 if(col){P.count('colapso',.5);if(down)s.colPos+=.5}
 const kc=sc>=.99?'ok':sc>=.8?'mid':'fail',kn=sn>=.95?'ok':sn>=.6?'mid':'fail';P.win('crit',kc);P.win('nc',kn);
 s.critStreak=kc==='ok'?s.critStreak+1:0;s.ncStreak=kn==='ok'?s.ncStreak+1:0;
 if(down&&s.rto==null&&sc>=.99){s.rto=t-s.tQueda;P.log('rto',{s:s.rto})}
 P.set('pc',Math.round(sc*100));
 // animação: o que o modelo decidiu
 P.send('cli','lb',kc==='ok'&&kn==='ok'?'ok':kc==='fail'?'fail':'mid');
 zonas.forEach(z=>P.send('lb',z,kc));if(c.derrubar&&down)P.send('lb','za','blocked');
 const prim=down?'dbS':'dbP';if(zonas[0])P.send(zonas[0],prim,dbDown?'fail':'ok');
 if(zonas.includes('zc'))P.send('zc','rec',kn)}

const palco={
 nodes:[
  {id:'za',label:'Zona A',x:.62,y:.16},{id:'dbP',label:'BD prim.',x:.88,y:.16},
  {id:'cli',label:'Clientes',x:.1,y:.5},{id:'lb',label:'Balanc.',x:.36,y:.5},{id:'zb',label:'Zona B',x:.62,y:.5},{id:'dbS',label:'BD réplica',x:.88,y:.5},
  {id:'zc',label:'Zona C',x:.62,y:.84},{id:'rec',label:'Recomend.',x:.88,y:.84}],
 edges:[{from:'cli',to:'lb'},{from:'lb',to:'za'},{from:'lb',to:'zb'},{from:'lb',to:'zc'},{from:'za',to:'dbP'},{from:'zb',to:'dbP'},{from:'zb',to:'dbS'},{from:'dbP',to:'dbS',dash:true},{from:'zc',to:'rec'},{from:'zc',to:'dbS'}],
 defaults:{derrubar:false,aa:true,cap:45,failoverAuto:true,replSync:true,bulkhead:true,shedding:true,degradar:false,retry:2,budget:true},
 controls:[
  {type:'toggle',key:'derrubar',label:'Derrubar zona A (t=4 s)',onTxt:'zona A cai',offTxt:'tudo de pé'},
  {type:'toggle',key:'aa',label:'Topologia',onTxt:'ativo-ativo (3 zonas)',offTxt:'ativo-passivo (A ativa)'},
  {type:'range',key:'cap',label:'Capacidade por zona',min:20,max:60,step:5,fmt:v=>v+' req/s'},
  {type:'toggle',key:'failoverAuto',label:'Failover do BD',onTxt:'automático (3 s)',offTxt:'manual (30 s)'},
  {type:'toggle',key:'replSync',label:'Réplica do BD',onTxt:'síncrona (RPO 0)',offTxt:'assíncrona (lag 1 s)'},
  {type:'toggle',key:'bulkhead',label:'Bulkhead (35% para o crítico)'},
  {type:'toggle',key:'shedding',label:'Load shedding (prioriza crítico)'},
  {type:'toggle',key:'degradar',label:'Degradação: não crítico de cache'},
  {type:'range',key:'retry',label:'Retries por falha',min:0,max:4},
  {type:'toggle',key:'budget',label:'Retry budget (10%)'}],
 presets:[
  {label:'Derrubar a zona A',cfg:{derrubar:true}},
  {label:'Sem folga N+1',cfg:{derrubar:true,cap:30,shedding:false,bulkhead:false}},
  {label:'Ativo-passivo com failover manual',cfg:{derrubar:true,aa:false,failoverAuto:false,replSync:false}},
  {label:'Retry storm',cfg:{derrubar:true,retry:3,budget:false,shedding:false,bulkhead:false}},
  {label:'BD fora, sem bulkhead',cfg:{derrubar:true,failoverAuto:false,bulkhead:false,shedding:false,retry:0}},
  {label:'Tudo frágil',cfg:{derrubar:true,aa:false,cap:35,failoverAuto:false,replSync:false,bulkhead:false,shedding:false,retry:3,budget:false}}],
 counters:[
  {key:'pc',label:'Crítico (Pix)',get:P=>Math.round((P.s.sc||0)*100)+'%'},
  {key:'pn',label:'Não crítico',get:P=>Math.round((P.s.sn||0)*100)+'%',dep:['pc']},
  {key:'rtoC',label:'RTO medido',get:P=>P.s.rto!=null?P.s.rto.toFixed(1)+' s':P.s.tQueda!=null?'aguardando':'—',dep:['pc']},
  {key:'perdas',label:'Perdidas (RPO)',tone:'fail'},
  {key:'ampC',label:'Carga ÷ demanda',get:P=>(P.s.amp||1).toFixed(2)+'×',dep:['pc']},
  {key:'colapso',label:'Colapso (s)',tone:'fail'}],
 windows:[{key:'crit',label:'Fluxo crítico (Pix)',size:12},{key:'nc',label:'Não crítico (extrato)',size:12}],
 legend:[['ok','≥ 99% crítico / ≥ 95% não crítico'],['mid','degradado'],['fail','fora ou em colapso'],['mute','zona caída']],
 configNome:'topologia e resiliência (simulação)',
 init(){return {tQueda:null,rto:null,falhas:0,falhasC:0,sc:1,sn:1,amp:1,col:false,colPos:0,critStreak:0,ncStreak:0,dbDown:false,zonas:[]}},
 tick(P){P.every('m',.5,()=>passo(P))},
 paint(P){const c=P.cfg,s=P.s,down=s.tQueda!=null;
  ['za','zb','zc'].forEach(z=>{const servindo=s.zonas.includes(z);const st=z==='za'&&down?'off':servindo?(s.col?'alert':'on'):'idle';
   P.node(z,{st,sub:z==='za'&&down?'fora do ar':servindo?c.cap*(c.aa?1:3)+' req/s':c.aa?'—':'passiva'})});
  P.node('lb',{st:s.col?'alert':'on',sub:'demanda '+DEM+'/s'});
  P.node('dbP',{st:down?'off':'on',sub:down?'perdido':'primário'});
  P.node('dbS',{st:s.dbDown?'mid':down?'on':'idle',sub:s.dbDown?(c.failoverAuto?'promovendo':'esperando operador'):down?'novo primário':c.replSync?'síncrona':'assíncrona'});
  P.node('rec',{st:c.degradar?'mid':'idle',sub:c.degradar?'cache':'ao vivo'});
  P.node('cli',{st:s.sc>=.99?'on':s.sc>=.8?'mid':'alert',sub:'Pix '+Math.round(s.sc*100)+'%'})},
 configText(c){return ['# topologia e resiliência — simulação didática',
  'topologia: '+(c.aa?'ativo-ativo   # A, B e C servem':'ativo-passivo # só A serve; B assume após failover + aquecimento'),
  'capacidade_por_zona: '+c.cap+'   # demanda total: '+DEM+' req/s',
  'banco:','  failover: '+(c.failoverAuto?'automatico   # detecção + promoção ≈ 3 s':'manual        # operador ≈ 30 s'),
  '  replica: '+(c.replSync?'sincrona entre zonas   # RPO 0':'assincrona             # lag ≈ 1 s'),
  'resilience4j:','  bulkhead:','    pix: { maxConcurrentCalls: "35% do pool" }   # '+(c.bulkhead?'ligado':'desligado'),
  '  retry:','    pix: { maxAttempts: '+(c.retry+1)+' }','  retry_budget: '+(c.budget?'10% da demanda':'sem limite'),
  'load_shedding: '+(c.shedding?'prioridade: pix > extrato > recomendacoes':'desligado'),
  'degradacao: '+(c.degradar?'extrato/recomendacoes do cache':'desligada'),
  'chaos:','  experimento: '+(c.derrubar?'derrubar zona A em t=4s':'nenhum')].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Pix com <b>${Math.round(s.sc*100)}%</b> de sucesso; não crítico com <b>${Math.round(s.sn*100)}%</b>. Carga oferecida ${(s.amp||1).toFixed(2)}× a demanda.`);
  if(s.tQueda==null)t.push(c.derrubar?'A zona A cai em t=4 s.':'Nada caiu. Ligue “Derrubar zona A” para o experimento.');
  else{t.push(s.rto!=null?`O Pix voltou a ≥ 99% em <b>${s.rto.toFixed(1)} s</b> após a queda.`:'O Pix ainda não voltou a ≥ 99%.');
   if(s.dbDown)t.push(c.failoverAuto?'BD em failover automático.':'BD esperando failover manual.')}
  if(P.c.perdas)t.push(`<b>${P.c.perdas}</b> transações confirmadas perdidas (réplica assíncrona).`);
  if(s.col)t.push('<b>Colapso</b>: pool acima de 130% sem descarte, a taxa útil despenca.');
  if(s.amp>1.2)t.push('Retries estão multiplicando a carga.');return t.join(' ')}
};

window.TEMA={
id:'sd-tolerancia-falhas',titulo:'Tolerância a falhas e alta disponibilidade',curto:'Tolerância a falhas',alvo:4,
premissa:'Nível assumido: intermediário (já usou timeout, retry e circuit breaker; lab Resiliência de APIs é complementar). Modelo de fluxo com regras didáticas declaradas; números são hipotéticos.',
palco,
inicio:{titulo:'Perder uma zona inteira e o Pix nem perceber',
 lead:'Alta disponibilidade não é “ter réplica”. É decidir <b>o que falha junto</b> (domínio de falha), <b>quanto sobra</b> quando falha (folga N+1), <b>como o tráfego muda de lugar</b> (failover) e <b>o que você abre mão</b> para proteger o essencial (bulkhead, load shedding, degradação). A prova: derrubar uma zona e manter os fluxos críticos sem cascata.',
 pontos:[['Por que existe','Hardware, zonas, deploys e dependências falham. Sem desenho, uma falha local vira indisponibilidade total por sobrecarga e retries.'],
  ['O que decide','Domínios de falha, redundância com folga, ativo-ativo × ativo-passivo, RTO/RPO por fluxo, isolamento e prioridade.'],
  ['O perigo silencioso','Falha em cascata: o que sobrou recebe a carga do que caiu, mais os retries. A causa raiz é pequena; o estrago vem da reação.'],
  ['Como saber','Chaos engineering: hipótese de estado estável, experimento controlado, raio de impacto limitado e métrica de negócio.']]},
labIntro:'Ligue “Derrubar zona A” e observe as duas janelas: Pix em cima, extrato embaixo. Cada passo do modelo é calculado a cada 0,5 s simulado, sem sorteio.',

context:[
 {titulo:'Estado estável',cfg:{},texto:'Três zonas ativas, 45 req/s cada, demanda de 90 req/s. Folga para perder uma zona inteira (N+1). Pix (crítico) precisa do BD primário na zona A.',olhe:'as duas janelas azuis.',foco:['lb','za','zb','zc']},
 {titulo:'Sem folga, a zona cai',cfg:{derrubar:true,cap:30,shedding:false,bulkhead:false},texto:'Com 30 req/s por zona, sobram 60 para 90 de demanda. A utilização passa de 130% e o pool compartilhado entra em colapso: tudo falha, inclusive o Pix.',olhe:'o contador de colapso e as duas janelas vermelhas.',foco:['zb','zc']},
 {titulo:'BD fora segurando threads',cfg:{derrubar:true,failoverAuto:false,bulkhead:false,shedding:false,retry:0},texto:'O BD primário caiu com a zona. Sem failover automático, requisições do Pix esperam o timeout e seguram threads que o extrato precisava. A falha do crítico derruba o não crítico.',olhe:'o extrato ficando vermelho sem ter nada a ver com o BD.',foco:['dbP','dbS']},
 {titulo:'Retries viram tempestade',cfg:{derrubar:true,retry:3,budget:false,shedding:false,bulkhead:false},texto:'Durante os 3 s de failover, cada falha gera 3 novas tentativas. Quando o BD volta, a carga já é o dobro da demanda e o sistema não sai do buraco.',olhe:'“Carga ÷ demanda” acima de 2×.',foco:['cli','lb']},
 {titulo:'Isolar, priorizar, limitar',cfg:{derrubar:true},texto:'Bulkhead isola o Pix, load shedding descarta primeiro o não crítico, retry budget limita a reação. A zona cai, o Pix sofre só o failover do BD e volta sozinho.',olhe:'RTO medido de poucos segundos e Pix azul depois.',foco:['lb','dbS']},
 {titulo:'Ativo-passivo e RPO',cfg:{derrubar:true,aa:false,failoverAuto:false,replSync:false},texto:'Tudo em A, B em espera fria. Detecção manual + aquecimento empurram o RTO para dezenas de segundos, e a réplica assíncrona perdeu o último segundo de transações.',olhe:'“Perdidas (RPO)” e o RTO aguardando.',foco:['za','zb','dbS']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:[
  ['Domínio de falha','<p>Conjunto de componentes que falham juntos: host, rack, zona de disponibilidade, região, conta de nuvem, deploy, configuração, dependência comum (DNS, IAM, certificado). Redundância só vale se as cópias estão em domínios diferentes.</p>'],
  ['Redundância e N+1','<p>Com N unidades necessárias, provisione N+1 (ou N+2 para manutenção + falha). Em 3 zonas, cada zona precisa aguentar 50% da demanda para perder uma: 3 × 50% = 150% do pico provisionado.</p>'],
  ['Ativo-ativo × ativo-passivo','<p><b>Ativo-ativo</b>: todos servem; perder um é perder capacidade, sem troca. Exige dados que funcionem nas duas pontas. <b>Ativo-passivo</b>: um serve, outro espera (quente, morno ou frio). Mais simples para dados; failover tem detecção, promoção e aquecimento, e o passivo nunca testado costuma falhar no dia.</p>'],
  ['Multi-AZ × multi-região','<p>Multi-AZ protege contra perda de datacenter com latência de 1–2 ms e replicação síncrona viável. Multi-região protege contra evento regional, mas a latência torna síncrono caro: RPO > 0 ou consenso multi-região.</p>'],
  ['RTO e RPO','<p><b>RTO</b>: quanto tempo até o serviço voltar. <b>RPO</b>: quanto dado confirmado se pode perder. São requisitos de negócio por fluxo, e cada nível custa: RPO 0 exige replicação síncrona; RTO de segundos exige ativo-ativo ou failover automático testado.</p>'],
  ['Degradação graciosa','<p>Quando falta capacidade, entregar menos em vez de nada: extrato do cache com “atualizado às…”, recomendações desligadas, limite de itens. Precisa ser desenhada e testada antes.</p>'],
  ['Bulkhead','<p>Compartimentos isolados (pools de threads/conexões, filas, instâncias) para que uma dependência lenta não consuma recursos de outra.</p>'],
  ['Load shedding','<p>Recusar rápido o que não cabe, por prioridade, antes que a fila cresça. Recusar barato (429/503 com Retry-After) protege a taxa útil.</p>'],
  ['Retry storm','<p>Cada camada repetindo multiplica a carga (3 camadas × 3 tentativas = 27×). Use backoff com jitter, retry budget (ex.: no máximo 10% de tentativas extras) e retry em uma camada só.</p>'],
  ['Chaos engineering','<p>Defina o estado estável por métrica de negócio (Pix/s com sucesso), formule a hipótese (“perder uma zona mantém o Pix ≥ 99%”), injete a falha com raio limitado e capacidade de abortar, e corrija o que a hipótese não aguentou.</p>']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Backup × DR','Backup é cópia; DR é capacidade de voltar a operar dentro de RTO/RPO, com processo testado.'],
  ['Redundância × disponibilidade','Duas cópias no mesmo domínio de falha caem juntas. Duas cópias sem folga caem por sobrecarga.'],
  ['Failover × recuperação','Trocar o tráfego é metade; a outra é reconciliar dados (RPO) e voltar (failback).'],
  ['Circuit breaker × bulkhead','Breaker para de chamar quem está falhando; bulkhead limita quanto recurso cada chamada pode consumir. Se complementam.'],
  ['Disponibilidade 99,99% × “4 noves em tudo”','Disponibilidade compõe: 3 dependências em série a 99,9% dão ≈ 99,7%.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Ativo-ativo multi-AZ com N+1','Fluxo crítico com RTO de segundos e dado com primário único por shard.','Estado que não aceita duas pontas e não há orçamento de folga.','RTO mínimo; paga 50% de capacidade ociosa em 3 zonas.'],
   ['Ativo-passivo (warm standby)','RTO de minutos aceitável; dados difíceis de dividir.','RTO de segundos; passivo que nunca recebe tráfego real.','Mais barato e simples; failover lento e pouco exercitado.'],
   ['Multi-região ativo-ativo','Evento regional precisa de RTO baixo e o domínio aceita home region ou consistência eventual.','Saldo/invariante global sem desenho de dados para isso.','Resiliência máxima; complexidade de dados, custo e latência.'],
   ['Degradação + load shedding','Pico ou perda de capacidade com fluxos de prioridades diferentes.','Todos os fluxos são igualmente críticos.','Protege o essencial; o não crítico fica pior de propósito.'],
   ['Só mais capacidade','Crescimento previsível, falha rara e custo aceitável.','Cascata por retry ou dependência lenta: capacidade não resolve.','Simples; caro e não isola falhas.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Falha em cascata','<p>Sobrecarga do que sobrou + retries + threads presas em dependência lenta. <b>Sinais:</b> latência sobe antes dos erros, filas crescem, carga oferecida > demanda. <b>Contenção:</b> shedding, bulkhead, breaker, retry budget.</p>'],
   ['Passivo que não funciona','<p>Configuração divergente, imagem antiga, quota de nuvem insuficiente, DNS com TTL alto. <b>Mitigação:</b> game days, failover periódico real, infra como código idêntica.</p>'],
   ['Custo da folga','<p>N+1 em 3 zonas = 150% do pico. Autoscaling ajuda, mas não reage em segundos e pode não ter capacidade na zona que sobrou (todos escalando ao mesmo tempo).</p>'],
   ['Dependência comum escondida','<p>Três zonas usando o mesmo cluster de cache, o mesmo provedor de identidade ou a mesma pipeline de deploy formam um domínio de falha único.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Banco fictício: decida por fluxo.',itens:[
   ['Pix (RTO segundos, RPO 0)','Ativo-ativo multi-AZ, réplica síncrona entre zonas, failover automático','Qualquer troca manual ou réplica assíncrona viola RTO/RPO.'],
   ['Extrato de 90 dias','Degradar para cache durante incidente','Atraso de minutos é aceitável; libera capacidade para o Pix.'],
   ['Relatório regulatório mensal (RTO 24 h)','Ativo-passivo / restauração de backup','Pagar ativo-ativo para isso é desperdício.'],
   ['Recomendações de produto','Desligar (feature flag) sob pressão','Não é essencial; é o primeiro a ser descartado.']]}]},
 DOSSIE({
  problema:'<p>O banco fictício opera Pix, extrato e recomendações em uma região com 3 zonas. Requisito: <b>perder uma zona inteira</b> mantendo o Pix com ≥ 99% de sucesso, RTO ≤ 6 s e RPO 0, <b>sem falha em cascata</b> nos demais fluxos.</p>',
  req:[['Funcional','Pix, consulta de extrato, recomendações.'],['Não funcional','Pix: disponibilidade 99,99% mensal (≈ 4,3 min/mês), RTO ≤ 6 s, RPO 0.'],['Não funcional','Extrato: RTO 5 min, pode servir dado com atraso sinalizado.'],['Não funcional','Recomendações: pode ser desligado.']],
  restr:['Uma região, 3 zonas; orçamento não permite 3× de capacidade.','BD relacional com primário único.','Clientes (apps) fazem retry: precisam respeitar Retry-After.'],
  cap:[['Demanda de pico','30 Pix/s + 60 leituras/s (hipótese)','30 + 60','90 req/s'],['Capacidade por zona para N+1','perder 1 de 3 zonas mantendo 100%','90 ÷ 2','45 req/s por zona'],['Capacidade total provisionada','3 zonas × 45','3 × 45','135 req/s (150% do pico)'],['Com degradação','não crítico a 40% do custo','30 + 60 × 0,4','54 req/s: cabe em 2 zonas de 35'],['Indisponibilidade permitida (Pix)','99,99% de 30 dias','43.200 min × 0,0001','≈ 4,3 min/mês'],['Retry budget','10% da demanda','0,1 × 90','≤ 9 req/s extras']],
  arq:'<pre> Clientes → Balanceador (multi-AZ)\n   ├─ Zona A: app (pools Pix | leitura) ── BD primário\n   ├─ Zona B: app (pools Pix | leitura) ── BD réplica síncrona (promove em ~3 s)\n   └─ Zona C: app (pools Pix | leitura) ── cache de extrato\n Load shedding no balanceador/gateway por prioridade.</pre>',
  com:[['Cliente → API','Síncrono com timeout curto e Retry-After','Pix precisa de resposta; retry controlado.'],['API → BD','Síncrono, pool dedicado por fluxo','Bulkhead por pool.'],['API → recomendações','Síncrono opcional com fallback','Pode ser desligado.'],['BD → réplica','Síncrono entre zonas','RPO 0 dentro da região.']],
  dados:[['Transações Pix','BD primário + réplica síncrona em outra zona','Forte, RPO 0'],['Extrato','Réplica/cache','Eventual sinalizado'],['Sessões','Store replicado multi-AZ','Perda tolerável (relogin)']],
  falhas:[['Zona A cai','Capacidade cai 1/3; BD promove réplica em ~3 s; shedding protege o Pix no meio tempo.'],['BD lento (não caído)','Breaker + bulkhead evitam threads presas; leitura degrada para cache.'],['Retry dos apps','Budget e Retry-After evitam tempestade.'],['Região inteira','Fora do escopo deste ADR: DR em segunda região com RTO de minutos (decisão separada).']],
  esc:['Escala horizontal por zona com autoscaling, mas folga mínima fixa para N+1.','Shedding por prioridade escala melhor que fila infinita.','Testar a capacidade de 2 zonas com teste de carga regularmente.'],
  seg:['Failover não pode desligar controles (WAF, autenticação) para “ganhar capacidade”.','Credenciais e certificados replicados nas 3 zonas (domínio de falha comum).','Game days com aprovação e raio de impacto definido.'],
  tmHead:['Critério','Ativo-ativo N+1','Ativo-passivo','Só capacidade'],
  tm:[['RTO','segundos','minutos','segundos (se não colapsar)'],['Custo','150% do pico','≈ 100–200%','alto'],['Isola cascata','com shedding/bulkhead','não por si','não'],['Complexidade','média','baixa (até o dia do failover)','baixa']],
  adr:'<p><b>ADR-033 · Alta disponibilidade do Pix.</b> <b>Decisão:</b> ativo-ativo em 3 zonas com 45 req/s por zona (N+1), réplica síncrona com failover automático, pools separados (bulkhead), shedding por prioridade e retry budget de 10%. <b>Consequências:</b> 50% de capacidade ociosa; extrato degrada durante incidentes. <b>Validação:</b> game day trimestral derrubando uma zona com hipótese “Pix ≥ 99% e RTO ≤ 6 s”.</p>'})],

passosCfg:{derrubar:true},
passos:[
 {titulo:'Anatomia de uma queda de zona',intro:'Linha do tempo do experimento com o desenho resiliente.',passos:[
  {t:'Estado estável',d:'Hipótese: “com a zona A fora, o Pix fica ≥ 99% e volta em ≤ 6 s”. Métrica: Pix com sucesso por segundo.',foco:['lb']},
  {t:'t=4 s: zona A cai',d:'Balanceador tira A por health check. Capacidade cai de 135 para 90 req/s.',foco:['za'],tipo:'fail'},
  {t:'BD promove a réplica',d:'Detecção + promoção ≈ 3 s. Como a réplica é síncrona, nenhuma transação confirmada se perde.',foco:['dbP','dbS'],caminho:['dbP','dbS'],tipo:'mid',code:"# PostgreSQL + Patroni (exemplo)\nsynchronous_mode: true\nsynchronous_commit: on\nttl: 30\nloop_wait: 10"},
  {t:'Durante o failover',d:'Pix falha rápido (pool isolado), extrato segue na réplica/cache. Retries limitados pelo budget.',foco:['zb','zc'],gate:'Bulkhead + budget: a falha fica no compartimento dela'},
  {t:'Recuperação',d:'Pix volta a ≥ 99%. RTO medido = tempo até isso. Relatório do experimento registra o que a hipótese não previu.',foco:['cli']}]},
 {titulo:'Como a cascata acontece',passos:[
  {t:'Sobrecarga',d:'O que sobrou recebe a carga do que caiu.',foco:['zb','zc'],tipo:'mid'},
  {t:'Latência sobe',d:'Filas crescem; requisições estouram timeout mesmo tendo sido processadas (trabalho desperdiçado).',foco:['lb'],tipo:'mid'},
  {t:'Retry',d:'Clientes repetem: a carga cresce justo quando a capacidade caiu.',foco:['cli','lb'],tipo:'fail',code:"// Resilience4j: retry com backoff exponencial e jitter\nRetryConfig.custom()\n  .maxAttempts(2)\n  .intervalFunction(IntervalFunction.ofExponentialRandomBackoff(200, 2.0, 0.5))\n  .build();"},
  {t:'Colapso',d:'Taxa útil despenca abaixo da capacidade nominal (congestion collapse). Sem ação, não volta nem quando a causa some.',foco:['zb','zc'],tipo:'fail'},
  {t:'Quebrando o ciclo',d:'Shedding por prioridade, retry budget, Retry-After e bulkhead.',foco:['lb'],code:"// Bulkhead dedicado ao Pix\nBulkheadConfig.custom().maxConcurrentCalls(35).maxWaitDuration(Duration.ZERO).build();"}]},
 {titulo:'Experimento de caos',passos:[
  {t:'Hipótese',d:'Escreva a métrica de negócio e o limite aceitável.'},
  {t:'Raio de impacto',d:'Comece em homologação ou com fração do tráfego; tenha botão de abortar.',gate:'Sem critério de aborto, não há experimento'},
  {t:'Injeção',d:'Ex.: AWS Fault Injection Service, Chaos Mesh, Toxiproxy ou desligar nós de uma zona.'},
  {t:'Observação',d:'RTO, RPO, erros por fluxo, carga oferecida ÷ demanda, saturação de pools.'},
  {t:'Aprendizado',d:'Cada desvio vira ação (ex.: retry budget faltando) e o experimento é repetido.'}]}],

cenarios:[
 Q('Capacidade de 30 req/s por zona e a zona A cai. O que acontece com o Pix?',['Fica perto de 67%','Cai bem abaixo disso: colapso','Fica em 100%: o Pix é prioritário'],1,'Sem shedding, utilização de 150% num pool compartilhado colapsa: a taxa útil fica menor que a capacidade restante.',
  {titulo:'Sem folga N+1',situacao:'30 req/s por zona, sem bulkhead nem shedding.',skill:'redundancia',setup:{derrubar:true,cap:30,shedding:false,bulkhead:false},rotulo:'sem folga',ate:P=>(P.c.colapso||0)>=2,tempo:10,resultado:P=>`Pix ${Math.round(P.s.sc*100)}%, colapso por ${P.c.colapso||0} s.`,erros:['Fazer a conta de capacidade com todas as zonas de pé.','Achar que autoscaling cobre em segundos.']}),
 Q('BD fora por 30 s (failover manual) e sem bulkhead. O extrato, que não usa o BD primário, é afetado?',['Não','Sim: threads presas no Pix consomem o pool compartilhado','Só o Pix sofre'],1,'Falha num fluxo vira falha de todos quando compartilham recursos.',
  {titulo:'Dependência lenta',situacao:'BD em failover manual, pool compartilhado.',skill:'bulkhead',setup:{derrubar:true,failoverAuto:false,bulkhead:false,shedding:false,retry:0},rotulo:'sem bulkhead',ate:P=>P.t>8,tempo:10,resultado:P=>`Extrato com ${Math.round(P.s.sn*100)}% durante a falha do BD.`,erros:['Achar que só o fluxo que usa a dependência sofre.']}),
 Q('Retries 3 e sem budget. Depois que o BD volta (3 s), o Pix se recupera?',['Sim, imediatamente','Não: a carga de retries mantém o sistema em colapso','Só o extrato se recupera'],1,'Metastable failure: o gatilho passou, mas a reação mantém a sobrecarga.',
  {titulo:'Retry storm',situacao:'3 retries por falha, sem budget, sem shedding.',skill:'retry',setup:{derrubar:true,retry:3,budget:false,shedding:false,bulkhead:false},rotulo:'retry storm',ate:P=>P.t>14,tempo:16,resultado:P=>`Carga ${P.s.amp.toFixed(2)}× a demanda; Pix ${Math.round(P.s.sc*100)}%.`,erros:['Somar retry em cliente, gateway e serviço.']}),
 Q('Capacidade de 35/zona, sem dinheiro para mais. Com load shedding, o Pix…',['Fica em 99%+ e o extrato perde parte','Fica igual ao extrato','Cai a zero'],0,'O Pix (30 req/s) cabe com folga nos 63 admitidos; o extrato fica com o resto.',
  {titulo:'Shedding por prioridade',situacao:'2 zonas de 35 req/s depois da queda.',skill:'degradacao',setup:{derrubar:true,cap:35,shedding:true,bulkhead:false,degradar:false},rotulo:'shedding',ate:P=>P.s.critStreak>=4,tempo:12,resultado:P=>`Pix ${Math.round(P.s.sc*100)}%, extrato ${Math.round(P.s.sn*100)}%.`,erros:['Descartar aleatoriamente em vez de por prioridade.']}),
 Q('Ativo-passivo com failover manual e réplica assíncrona. Qual é o RTO e o RPO?',['Segundos e zero','Dezenas de segundos e perda de transações','Zero e zero'],1,'30 s de detecção manual + 6 s de aquecimento; o último segundo de transações não replicou.',
  {titulo:'Ativo-passivo frio',situacao:'Só A serve; B assume após failover manual.',skill:'failover',setup:{derrubar:true,aa:false,failoverAuto:false,replSync:false},rotulo:'ativo-passivo',ate:P=>P.t>12,tempo:14,resultado:P=>`RTO: ${P.s.rto!=null?P.s.rto.toFixed(1)+' s':'ainda fora'}; perdidas: ${P.c.perdas||0}.`,erros:['Medir RTO só pelo tempo de promover o BD, esquecendo detecção e aquecimento.']}),
 Q('Degradação ligada (extrato do cache), 35/zona, sem shedding. A zona cai. O Pix…',['Colapsa','Fica ≥ 99%: a carga total cabe','Fica em 50%'],1,'30 + 60 × 0,4 = 54 req/s cabem em 70. Degradar reduz demanda; shedding reduz admissão.',
  {titulo:'Degradação graciosa',situacao:'Extrato e recomendações servidos de cache.',skill:'degradacao',setup:{derrubar:true,cap:35,degradar:true,shedding:false,bulkhead:false},rotulo:'degradar',ate:P=>P.s.critStreak>=4,tempo:12,resultado:P=>`Pix ${Math.round(P.s.sc*100)}%, extrato ${Math.round(P.s.sn*100)}% (do cache).`,erros:['Degradar sem avisar o usuário que o dado está atrasado.']})],

skills:[
 {id:'redundancia',nome:'Domínios de falha e folga N+1',curto:'N+1',
  main:Q('3 zonas de 30 req/s, demanda 90. A zona A cai. Sobra quanto?',['90','60','30'],1,'2 × 30 = 60 < 90.',{setup:{derrubar:true,cap:30,shedding:false,bulkhead:false},rotulo:'sem folga',ate:P=>P.t>7,tempo:8,resultado:P=>`Pix ${Math.round(P.s.sc*100)}%.`}),
  nar:Q('Para perder 1 de 3 zonas mantendo 100%, cada zona precisa aguentar…',['33% do pico','50% do pico','100% do pico'],1,'2 zonas × 50% = 100%.'),
  devil:Q('Duas réplicas em zonas diferentes, mas o mesmo cluster de cache e o mesmo deploy. Estou redundante?',['Sim','Não: cache e deploy são domínios de falha comuns','Só se o cache for grande'],1,'Redundância exige independência.'),
  explica:'Redundância só protege se as cópias estão em <b>domínios de falha diferentes</b> e se o que sobra <b>aguenta a carga</b>. Em 3 zonas, cada uma aguenta 50% do pico (N+1). Sem isso, a falha local vira sobrecarga global.',
  reteste:Q('4 zonas, demanda 120. Capacidade mínima por zona para perder 1?',['30','40','60'],1,'120 ÷ 3 = 40.'),
  tarefa:{texto:'Sem shedding nem degradação, faça a queda da zona A deixar <b>Pix e extrato saudáveis por 8 janelas seguidas</b>.',setup:{derrubar:true,cap:30,shedding:false,bulkhead:false,degradar:false,retry:0},restricao:c=>c.derrubar&&c.aa&&!c.shedding&&!c.degradar,check:P=>P.s.tQueda!=null&&P.t-P.s.tQueda>=6&&P.s.critStreak>=8&&P.s.ncStreak>=8,
   dica:'Faça a conta: quanto cada zona precisa aguentar quando uma some?',ok:'Folga N+1: perder uma zona é perder capacidade sobrando, não serviço.'}},
 {id:'failover',nome:'Ativo-ativo, failover e RTO/RPO',curto:'RTO/RPO',
  main:Q('Ativo-passivo com failover manual. O RTO medido fica…',['≈ 3 s','≈ 36 s','0 s'],1,'30 s de operador + 6 s de aquecimento.',{setup:{derrubar:true,aa:false,failoverAuto:false},rotulo:'ativo-passivo',ate:P=>P.t>10,tempo:12,resultado:P=>`RTO: ${P.s.rto!=null?P.s.rto.toFixed(1)+' s':'ainda fora'}.`}),
  nar:Q('RPO 0 exige…',['Backup diário','Replicação síncrona do que foi confirmado','Failover automático'],1,'Confirmar só depois de existir cópia em outro domínio.'),
  devil:Q('Failover automático é sempre melhor que manual?',['Sim','Não: detecção errada causa failover à toa ou split brain; precisa de quorum/fencing e testes','Sim, se for rápido'],1,'Automático exige detector confiável (lab Consenso).'),
  explica:'<b>RTO</b> = detecção + decisão + promoção + aquecimento + propagação (DNS, pools). <b>RPO</b> = dado confirmado e não replicado. Ativo-ativo elimina a troca da camada de app; o dado ainda tem primário e precisa de failover automático com réplica síncrona para RPO 0.',
  reteste:Q('Réplica assíncrona com lag de 1 s a 30 transações/s. RPO aproximado?',['0','≈ 30 transações','≈ 1 transação'],1,'1 s × 30/s.'),
  tarefa:{texto:'A zona A cai: Pix de volta em <b>≤ 6 s</b>, <b>nenhuma transação perdida</b> e saudável por <b>6 janelas</b>. Ajuste e use “Reiniciar palco”.',setup:{derrubar:true,aa:false,failoverAuto:false,replSync:false},restricao:c=>c.derrubar,check:P=>P.s.tQueda!=null&&P.s.rto!=null&&P.s.rto<=6&&!(P.c.perdas)&&P.s.critStreak>=6,
   dica:'Três tempos somam no RTO e um detalhe define o RPO.',ok:'RTO de segundos e RPO 0: troca automática, réplica síncrona e nada esperando aquecer.'}},
 {id:'bulkhead',nome:'Bulkheads e isolamento',curto:'Bulkhead',
  main:Q('BD fora e pool compartilhado. O extrato…',['Segue normal','Cai junto','Fica mais rápido'],1,'Threads presas no Pix.',{setup:{derrubar:true,failoverAuto:false,bulkhead:false,shedding:false,retry:0},rotulo:'sem bulkhead',ate:P=>P.t>8,tempo:10,resultado:P=>`Extrato ${Math.round(P.s.sn*100)}%.`}),
  nar:Q('O que o bulkhead limita?',['Quantas vezes repetir','Quanto recurso cada fluxo/dependência pode ocupar','Quanto tempo esperar'],1,'Compartimentos.'),
  devil:Q('Com bulkhead, o Pix volta mais rápido?',['Sim','Não: ele continua sem BD; o bulkhead protege os outros fluxos','Sim, se o pool for maior'],1,'Isolamento limita o raio, não cura a causa.'),
  explica:'Pools separados (threads, conexões, instâncias) por fluxo ou dependência. A falha do Pix fica no compartimento do Pix. Combine com timeout curto e circuit breaker para liberar recurso rápido.',
  reteste:Q('Bulkhead do Pix com 35% da capacidade e demanda de Pix 30 de 90. Em operação normal…',['O Pix sofre','Cabe','O extrato sofre'],1,'0,35 × 135 = 47 ≥ 30.'),
  tarefa:{texto:'Com o BD em <b>failover manual</b> (30 s fora), mantenha o <b>extrato saudável por 8 janelas</b> depois da queda, sem load shedding.',setup:{derrubar:true,failoverAuto:false,bulkhead:false,shedding:false,retry:0},restricao:c=>!c.failoverAuto&&!c.shedding&&c.derrubar,check:P=>P.s.tQueda!=null&&P.t-P.s.tQueda>=5&&P.s.ncStreak>=8&&P.s.dbDown,
   dica:'O BD continua fora; o que muda é quem paga por isso.',ok:'A falha da dependência do Pix ficou no compartimento do Pix.'}},
 {id:'retry',nome:'Retry storm e falha em cascata',curto:'Retry',
  main:Q('Retries 3 sem budget. A carga oferecida fica…',['≈ 1×','Bem acima de 1×','Abaixo de 1×'],1,'Falhas geram tentativas.',{setup:{derrubar:true,retry:3,budget:false,shedding:false,bulkhead:false},rotulo:'storm',ate:P=>P.s.amp>1.5,tempo:10,resultado:P=>`Carga ${P.s.amp.toFixed(2)}×.`}),
  nar:Q('Por que o sistema não volta quando o BD volta?',['Porque o BD é lento','Porque a carga de retries mantém a sobrecarga','Porque o cache esfriou'],1,'Falha metaestável.'),
  devil:Q('Então zero retry é o certo?',['Sim','Não: retry recupera falhas transitórias; o problema é retry sem limite, sem jitter e em várias camadas','Só no cliente'],1,'Budget, backoff com jitter e uma camada.'),
  explica:'Cada falha vira mais tentativas exatamente quando falta capacidade. <b>Retry budget</b> limita as tentativas a uma fração do tráfego; <b>backoff com jitter</b> espalha; <b>Retry-After</b> e shedding avisam o cliente. Retry em uma camada só.',
  reteste:Q('3 camadas, 3 tentativas cada. Multiplicação no pior caso?',['9×','27×','3×'],1,'3 × 3 × 3.'),
  tarefa:{texto:'Com 50 req/s por zona (folga pequena) e clientes com <b>pelo menos 2 retries</b>: Depois da queda, deixe a carga ≤ <b>1,15×</b> a demanda e o Pix saudável por <b>8 janelas</b>.',setup:{derrubar:true,cap:50,retry:3,budget:false,shedding:false,bulkhead:false},restricao:c=>c.retry>=2&&c.derrubar&&c.cap<=50,check:P=>P.s.tQueda!=null&&P.t-P.s.tQueda>=6&&P.s.amp<=1.15&&P.s.critStreak>=8,
   dica:'Não dá para mudar o cliente; dá para limitar quanto a repetição pode pesar.',ok:'A reação deixou de amplificar o problema.'}},
 {id:'degradacao',nome:'Load shedding e degradação graciosa',curto:'Degradação',
  main:Q('35/zona com shedding. O Pix após a queda…',['≥ 99%','Colapsa','Fica igual ao extrato'],0,'Prioridade.',{setup:{derrubar:true,cap:35,shedding:true,bulkhead:false},rotulo:'shedding',ate:P=>P.s.critStreak>=3,tempo:10,resultado:P=>`Pix ${Math.round(P.s.sc*100)}%, extrato ${Math.round(P.s.sn*100)}%.`}),
  nar:Q('Load shedding funciona porque…',['Recusar rápido custa pouco e evita fila','Aumenta a capacidade','Esconde o erro'],0,'Fila infinita é latência infinita.'),
  devil:Q('Degradar o extrato não é “entregar errado”?',['É','Não, se o dado vier com carimbo de hora e o negócio aceitar atraso','Só se for crítico'],1,'Degradação é contrato combinado, não improviso.'),
  explica:'<b>Shedding</b> recusa por prioridade antes da saturação (429/503 + Retry-After). <b>Degradação</b> reduz o custo do que é servido (cache, menos itens, sem recomendações). Os dois precisam de prioridade definida pelo negócio.',
  reteste:Q('Bulkhead sozinho resolve 2 zonas de 35 com Pix de 30?',['Sim','Não: 35% de 70 = 24,5 < 30','Só com retry'],1,'Reserva estática pode ficar pequena após a perda.'),
  tarefa:{texto:'Sem aumentar a capacidade (<b>≤ 35/zona</b>), mantenha o Pix saudável por <b>8 janelas</b> após a queda.',setup:{derrubar:true,cap:35,shedding:false,bulkhead:false,degradar:false,retry:0},restricao:c=>c.cap<=35&&c.derrubar&&c.aa,check:P=>P.s.tQueda!=null&&P.t-P.s.tQueda>=6&&P.s.critStreak>=8,
   dica:'Ou você serve menos do que não é essencial, ou serve o não essencial mais barato.',ok:'Capacidade escassa foi para o que importa.'}}],

diagnostico:[
 Q('3 zonas, demanda 90. Capacidade mínima por zona para perder uma?',['30','45','90','Não sei'],1,'',{skill:'redundancia'}),
 Q('RPO 0 exige…',['Backup diário','Replicação síncrona','Ativo-passivo','Não sei'],1,'',{skill:'failover'}),
 Q('Uma dependência lenta derruba fluxos que não a usam. Falta…',['Retry','Bulkhead','Cache','Não sei'],1,'',{skill:'bulkhead'}),
 Q('O gatilho da falha passou, mas o sistema não volta. Causa provável?',['Hardware','Retries amplificando','DNS','Não sei'],1,'',{skill:'retry'}),
 Q('Load shedding recusa…',['Aleatoriamente','Por prioridade, cedo e barato','Só o crítico','Não sei'],1,'',{skill:'degradacao'})],

final:{pergunta:Q('Prova: vamos derrubar a zona A. Está ativo-passivo, failover manual, réplica assíncrona, sem bulkhead/shedding, 3 retries sem budget, 35 req/s por zona. Qual conjunto mínimo de decisões?',['Só aumentar a capacidade','Ativo-ativo, failover automático com réplica síncrona, isolar/priorizar o Pix e limitar retries','Só retry budget','Desligar retries'],1,'RTO pede ativo-ativo + failover automático; RPO pede réplica síncrona; sem cascata pede isolamento/prioridade e retry limitado.',{setup:{derrubar:true,aa:false,cap:35,failoverAuto:false,replSync:false,bulkhead:false,shedding:false,retry:3,budget:false},rotulo:'tudo frágil',tempo:8}),
 tarefa:{texto:'Derrube a zona A com <b>no máximo 35 req/s por zona</b> e clientes com <b>≥ 2 retries</b>: Pix de volta em <b>≤ 6 s</b>, <b>RPO 0</b>, <b>nenhum colapso</b> após a queda e Pix saudável por <b>10 janelas</b>. Ajuste e “Reiniciar palco”.',
  setup:{derrubar:true,aa:false,cap:35,failoverAuto:false,replSync:false,bulkhead:false,shedding:false,degradar:false,retry:3,budget:false},restricao:c=>c.derrubar&&c.cap<=35&&c.retry>=2,
  check:P=>P.s.tQueda!=null&&P.t-P.s.tQueda>=10&&P.s.rto!=null&&P.s.rto<=6&&!(P.c.perdas)&&P.s.colPos===0&&P.s.critStreak>=10,
  dica:'Topologia, dado, isolamento e reação. Cada contador vermelho aponta para uma delas.',ok:'Zona inteira perdida, Pix preservado, nenhuma transação perdida e nenhuma cascata.'}},

casos:[
 {tipo:'grupo',titulo:'Cases',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · Game day de zona (hipotético)','<p>Hipótese: perder a zona A mantém Pix ≥ 99%. Resultado: Pix ok, mas o extrato caiu porque todos os pods de cache estavam na zona A (afinidade esquecida). <b>Ação:</b> topology spread constraints e teste repetido.</p>'],
  ['Case 2 · Tempestade de retries (padrão documentado)','<p>Relatórios públicos de incidentes de grandes provedores descrevem falhas metaestáveis: um gatilho curto, seguido de retries que mantêm o sistema sobrecarregado. Ver Bronson et al., “Metastable Failures in Distributed Systems” (HotOS 2021).</p>'],
  ['Case 3 · Chaos Monkey (documentado)','<p>A Netflix publicou o Chaos Monkey (2011) para desligar instâncias em produção e forçar serviços a tolerar perda de nós; o Simian Army ampliou para zonas e latência. A ideia central — testar a falha antes que ela teste você — virou os Principles of Chaos Engineering.</p>'],
  ['Case 4 · DR regional (hipotético)','<p>Requisito: RTO 1 h, RPO 5 min para a região inteira. Decisão: pilot light na segunda região com réplica assíncrona e infraestrutura como código. Rejeitado: ativo-ativo multi-região para o saldo (custo e complexidade de dados).</p>']]}]},
 {tipo:'grupo',titulo:'Estratégias de DR',blocos:[{tipo:'tabela',head:['Estratégia','RTO típico','RPO típico','Custo relativo'],rows:[['Backup e restore','horas','horas','baixo'],['Pilot light','dezenas de minutos','minutos','baixo-médio'],['Warm standby','minutos','segundos a minutos','médio'],['Ativo-ativo multi-site','segundos','zero a segundos','alto']],nota:'Faixas qualitativas usadas no AWS Well-Architected (pilar de confiabilidade); valores reais dependem do seu desenho e testes.'}]},
 {tipo:'grupo',titulo:'Banca: defenda a arquitetura',blocos:[{tipo:'revelar',itens:[
  ['Por que pagar 50% de folga?','Porque o requisito é perder uma zona sem perder o Pix; a alternativa é shedding/degradação, que já está no desenho para o resto.','Capacity Estimation.','E se o autoscaling resolver?'],
  ['Como sabe que o failover funciona?','Game day trimestral com métrica de negócio, critério de aborto e RTO medido.','Prova final.','Quando foi o último?'],
  ['Por que não multi-região já?','Requisito atual é zona; região tem RTO de 1 h aceito pelo negócio e custo de dados muito maior.','ADR-033.','E se o regulador pedir?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Domínio de falha · redundância · N+1 · composição de disponibilidade'],['Topologia','Ativo-ativo · ativo-passivo · multi-AZ · multi-região'],['Recuperação','Failover automático · RTO · RPO · DR'],['Contenção','Bulkhead · load shedding · degradação · retry budget'],['Prática','Chaos engineering · game days'],['Próximos','Consenso · Consistência · SRE/SLO']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['N+1','Uma unidade de folga além do necessário.'],['RTO','Tempo máximo até voltar.'],['RPO','Perda máxima de dado confirmado.'],['Metastable failure','Sobrecarga que se sustenta depois que o gatilho some.'],['Retry budget','Limite de tentativas extras como fração do tráfego.'],['Pilot light','DR com o mínimo ligado (dados) e o resto criado no failover.']]},
 {tipo:'lista',titulo:'Referências',itens:[
  lnk('AWS Well-Architected: pilar de confiabilidade (DR)','https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html'),
  lnk('Principles of Chaos Engineering','https://principlesofchaos.org/'),
  lnk('Google SRE Book: Addressing Cascading Failures','https://sre.google/sre-book/addressing-cascading-failures/'),
  lnk('Bronson et al., Metastable Failures in Distributed Systems (HotOS 2021)','https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf'),
  lnk('Resilience4j: Bulkhead e Retry','https://resilience4j.readme.io/docs'),
  lnk('AWS Builders Library: Timeouts, retries and backoff with jitter','https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/')]}]
};
})();
