/* Tema: CQRS e Event Sourcing — comandos × queries, event store, projeções, replay, snapshots, evolução de eventos. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const CONTAS=['A1','A2','A3'];

/* ---------- simulação ----------
   Banco fictício, três contas. Comandos: depósito de 100, saque de 50 a cada 4º comando e, quando "corridas" > 0,
   pares de saques simultâneos do saldo inteiro (dois aparelhos). Tudo determinístico (regra de proporção, sem sorteio).
   Com ES: o estado é a soma dos eventos; carregar o agregado lê os eventos desde o último snapshot (a cada 10).
   Sem ES: o estado é uma linha na tabela (CRUD). Com CQRS: um projetor assíncrono atualiza o modelo de leitura. */
const hit=(i,p)=>p>0&&Math.floor(i*p/100)>Math.floor((i-1)*p/100);
const saldo=(P,a)=>P.s.saldo[a];
const custo=(P,a)=>{const c=P.cfg,n=P.s.ev[a].length;if(!c.es)return 1;return c.snapshot?(n%10)+1:Math.max(1,n)};
const diverg=P=>P.cfg.cqrs&&!P.s.rb?CONTAS.filter(a=>P.s.read[a]!==P.s.hs[a][P.s.rv[a]]).length:0;
function grava(P,a,tipo,valor){const c=P.cfg,s=P.s;s.ver[a]++;s.saldo[a]+=tipo==='dep'?valor:-valor;s.hs[a][s.ver[a]]=s.saldo[a];
 const e={a,tipo,valor,ver:s.ver[a],v:c.v2?2:1};
 if(c.es){s.ev[a].push(e);P.send('api','es','ok')}else P.send('api','tab','ok');
 if(c.cqrs){if(s.rb)s.pq.push(Object.assign({at:0},e));else s.pq.push(Object.assign({at:P.t+c.lag},e))}
 s.ultimo={a,ver:s.ver[a]};P.count('cmds');P.log('evento',e)}
function carrega(P,a){const k=custo(P,a);P.s.custo=k;P.s.maxCusto=Math.max(P.s.maxCusto,k);P.count('lidos',k);
 if(P.cfg.es&&P.cfg.snapshot)P.send('snap','api','mid');else if(P.cfg.es)P.send('es','api',k>50?'mid':'ok');else P.send('tab','api','ok');return k}
function comando(P){const c=P.cfg,s=P.s;const i=++s.n;const a=CONTAS[i%3];
 P.send('cli','api','ok');
 if(hit(i,c.conc)&&saldo(P,a)>0){const v=saldo(P,a);carrega(P,a);const verLida=s.ver[a];
  grava(P,a,'saq',v);
  if(c.versao&&s.ver[a]!==verLida){P.count('conflitos');P.flash('api','alert');carrega(P,a);
   if(saldo(P,a)>=v)grava(P,a,'saq',v);else{P.count('rejeitados');P.send('api','cli','blocked');P.log('conflito-rejeitado',{a})}}
  else{grava(P,a,'saq',v);P.count('violacao');P.flash('api','alert');P.log('saque-sem-saldo',{a,saldo:saldo(P,a)})}
  return}
 carrega(P,a);
 if(i%4===0){if(saldo(P,a)>=50)grava(P,a,'saq',50);else{P.count('rejeitados');P.send('api','cli','blocked')}}
 else grava(P,a,'dep',100)}
function projeta(P,e){const c=P.cfg,s=P.s;
 if(e.v===1&&c.v2&&!c.upcaster){P.count('erroProj');P.flash('proj','alert');P.log('evento-v1-ilegivel',{a:e.a,ver:e.ver});s.rv[e.a]=e.ver;return}
 if(e.tipo==='dep')s.read[e.a]+=e.valor;else if(!(c.bugProj||P.t<c.bugAte))s.read[e.a]-=e.valor;
 s.rv[e.a]=e.ver}
function projetor(P){const c=P.cfg,s=P.s;if(!c.cqrs)return;
 if(c.rebuild&&!s.rbFeito&&!s.rb){
  if(c.es){s.rb={lista:CONTAS.flatMap(a=>s.ev[a]),i:0};CONTAS.forEach(a=>{s.read[a]=0;s.rv[a]=0});s.pq=[];P.log('rebuild-inicio',{eventos:s.rb.lista.length})}
  else{CONTAS.forEach(a=>{s.read[a]=s.saldo[a];s.rv[a]=s.ver[a]});s.pq=[];s.rbFeito=true;P.count('rebuilds');P.log('rebuild-da-tabela')}}
 if(!c.rebuild)s.rbFeito=false;
 if(s.rb){for(let k=0;k<3&&s.rb.i<s.rb.lista.length;k++)projeta(P,s.rb.lista[s.rb.i++]);P.send('es','proj','mid');
  if(s.rb.i>=s.rb.lista.length){s.rb=null;s.rbFeito=true;P.count('rebuilds');P.log('rebuild-fim')}return}
 while(s.pq.length&&s.pq[0].at<=P.t){const e=s.pq.shift();projeta(P,e);P.send(c.v2&&c.upcaster&&c.es?'upc':'es','proj',c.bugProj&&e.tipo==='saq'?'fail':'ok',()=>P.send('proj','read','ok'))}}
function consulta(P){const c=P.cfg,s=P.s;const j=++s.nq;P.count('consultas');
 const audit=hit(j,c.audit);const a=s.ultimo&&j%2?s.ultimo.a:CONTAS[j%3];
 const res=(k,why)=>{P.win('q',k);P.log('consulta',{a,k,why})};
 if(audit){if(!c.es){P.count('semHist');P.send('query','cli','fail');return res('fail','sem histórico: CRUD só guarda o estado atual')}
  P.send('cli','query','ok',()=>P.send('query','read','ok'));return res('ok','saldo em data passada (eventos)')}
 if(!c.cqrs){const k=custo(P,a);P.send('cli','api','ok');if(k>50){P.count('lentas');return res('mid','consulta no modelo de escrita: replay de '+k+' eventos')}return res('ok','consulta no modelo de escrita')}
 P.send('cli','query','ok',()=>P.send('query','read','ok'));
 const stale=s.ultimo&&s.rv[a]<s.ver[a];
 if(stale){if(c.ryw){P.count('esperas');return res('mid','esperou a projeção alcançar a versão do comando')}P.count('velhas');return res('fail','leu antes da projeção: não viu o próprio comando')}
 if(s.read[a]!==s.saldo[a]&&!s.rb)return res('fail','modelo de leitura divergente');
 res('ok','leitura atualizada')}

const palco={
 nodes:[
  {id:'query',label:'Consulta',x:.1,y:.16},{id:'read',label:'Leitura',x:.36,y:.16},{id:'proj',label:'Projetor',x:.62,y:.16},
  {id:'cli',label:'Cliente',x:.1,y:.5},{id:'api',label:'Comando',x:.36,y:.5},{id:'es',label:'Eventos',x:.62,y:.5},{id:'upc',label:'Upcaster',x:.88,y:.5},
  {id:'tab',label:'Tabela',x:.36,y:.84},{id:'snap',label:'Snapshot',x:.62,y:.84}],
 edges:[{from:'cli',to:'query',show:c=>c.cqrs},{from:'query',to:'read',show:c=>c.cqrs},{from:'proj',to:'read',show:c=>c.cqrs},
  {from:'cli',to:'api'},{from:'api',to:'es',show:c=>c.es},{from:'api',to:'tab',show:c=>!c.es},{from:'snap',to:'api',dash:true,show:c=>c.es&&c.snapshot},
  {from:'es',to:'proj',show:c=>c.cqrs&&c.es},{from:'es',to:'upc',dash:true,show:c=>c.es&&c.v2},{from:'upc',to:'proj',dash:true,show:c=>c.es&&c.v2&&c.upcaster},
  {from:'tab',to:'proj',dash:true,bend:-.25,show:c=>c.cqrs&&!c.es}],
 defaults:{bugAte:0,taxa:1.5,conc:0,hist:0,lag:.5,audit:0,es:true,cqrs:true,versao:true,snapshot:true,ryw:true,bugProj:false,v2:false,upcaster:true,rebuild:false},
 controls:[
  {type:'range',key:'taxa',label:'Comandos por segundo',min:0,max:4,step:.5},
  {type:'range',key:'conc',label:'Saques simultâneos (corridas)',min:0,max:40,step:5,fmt:v=>v+'%'},
  {type:'range',key:'hist',label:'Eventos antigos por conta',min:0,max:300,step:25},
  {type:'range',key:'lag',label:'Atraso do projetor',min:0,max:5,step:.5,fmt:v=>v+' s'},
  {type:'range',key:'audit',label:'Consultas de auditoria (saldo em data passada)',min:0,max:50,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'es',label:'Persistência',onTxt:'Event Sourcing',offTxt:'estado atual (CRUD)'},
  {type:'toggle',key:'cqrs',label:'Leitura',onTxt:'CQRS: modelo de leitura separado',offTxt:'no modelo de escrita'},
  {type:'toggle',key:'versao',label:'Versão esperada no append (concorrência otimista)'},
  {type:'toggle',key:'snapshot',label:'Snapshot a cada 10 eventos'},
  {type:'toggle',key:'ryw',label:'Consulta espera a versão do comando'},
  {type:'toggle',key:'bugProj',label:'Projetor com bug (ignora saques)'},
  {type:'toggle',key:'v2',label:'Evento SaqueRealizado v2 (campo renomeado)'},
  {type:'toggle',key:'upcaster',label:'Upcaster v1 → v2'},
  {type:'toggle',key:'rebuild',label:'Reconstruir projeção (replay)'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Dois aparelhos sacam juntos',cfg:{conc:30,versao:false}},
  {label:'Projetor atrasado, sem espera',cfg:{lag:3,ryw:false}},
  {label:'Conta antiga sem snapshot',cfg:{hist:250,snapshot:false}},
  {label:'Projetor com bug',cfg:{bugProj:true}},
  {label:'v2 sem upcaster + rebuild',cfg:{v2:true,upcaster:false,hist:50,rebuild:true}},
  {label:'CRUD e o auditor chegou',cfg:{es:false,audit:30}}],
 counters:[
  {key:'cmds',label:'Comandos aceitos'},
  {key:'violacao',label:'Saques sem saldo',tone:'fail'},
  {key:'velhas',label:'Leituras velhas',tone:'fail'},
  {key:'custoC',label:'Eventos lidos por comando',get:P=>String(P.s.custo),dep:['lidos'],tone:'mid'},
  {key:'divC',label:'Leitura divergente',get:P=>diverg(P)+' conta(s)',dep:['cmds','rebuilds'],tone:'fail'},
  {key:'erroProj',label:'Falhas no projetor',tone:'fail'}],
 windows:[{key:'q',label:'Últimas consultas',size:12}],
 legend:[['ok','comando/consulta correto'],['mid','consulta esperou, lenta ou replay'],['fail','sem saldo, leitura velha, divergente ou sem histórico'],['mute','comando rejeitado']],
 configNome:'application.yml + decisões (simulação)',
 init(P){const c=P.cfg,s={n:0,nq:0,ev:{},saldo:{},ver:{},read:{},rv:{},pq:[],rb:null,rbFeito:false,ultimo:null,custo:0,maxCusto:0,hs:{}};
  CONTAS.forEach(a=>{s.ev[a]=[];s.hs[a]=[0];for(let k=1;k<=c.hist;k++)s.hs[a][k]=k*100;for(let k=1;k<=c.hist;k++)s.ev[a].push({a,tipo:'dep',valor:100,ver:k,v:1});s.saldo[a]=c.hist*100;s.ver[a]=c.hist;s.read[a]=s.saldo[a];s.rv[a]=c.hist});return s},
 tick(P){const c=P.cfg;if(c.taxa>0)P.every('cmd',1/c.taxa,()=>comando(P));P.every('q',.5,()=>consulta(P));projetor(P)},
 paint(P){const c=P.cfg,s=P.s;const tot=CONTAS.reduce((x,a)=>x+s.ev[a].length,0);
  P.node('cli',{st:'on',sub:c.taxa+' cmd/s'});
  P.node('api',{st:P.c.violacao?'alert':'on',sub:c.versao?'versão esperada':'sem checagem'});
  P.node('es',{st:c.es?'on':'off',sub:c.es?tot+' eventos':'desligado'});
  P.node('tab',{st:c.es?'off':'on',sub:c.es?'não usada':'só estado atual'});
  P.node('snap',{st:c.es&&c.snapshot?'on':'off',sub:c.es&&c.snapshot?'a cada 10':'sem snapshot'});
  P.node('upc',{st:!c.es||!c.v2?'off':c.upcaster?'on':'alert',sub:!c.v2?'só v1':c.upcaster?'v1 → v2':'faltando'});
  P.node('proj',{st:!c.cqrs?'off':s.rb?'mid':c.bugProj||P.c.erroProj?'alert':'on',sub:!c.cqrs?'sem CQRS':s.rb?'replay '+s.rb.i+'/'+s.rb.lista.length:'atraso '+c.lag+' s'});
  P.node('read',{st:!c.cqrs?'off':diverg(P)?'alert':'on',sub:!c.cqrs?'—':CONTAS.map(a=>s.read[a]).join(' · ')});
  P.node('query',{st:c.cqrs?'on':'off',sub:c.ryw?'espera versão':'lê o que houver'})},
 configText(c){return [
  '# Decisões do serviço de contas — simulação didática',
  'escrita:',
  '  persistencia: '+(c.es?'event-store   # append-only, stream por conta':'tabela conta (UPDATE)'),
  '  concorrencia: '+(c.versao?(c.es?'expectedRevision no append':'@Version (lock otimista)'):'nenhuma'),
  '  snapshot: '+(c.es?(c.snapshot?'a cada 10 eventos':'desligado'):'n/a'),
  'leitura:',
  '  modelo: '+(c.cqrs?'projeção separada (read model)':'mesmo modelo da escrita'),
  '  atraso_projetor: '+c.lag+'s',
  '  read_your_writes: '+(c.ryw?'consulta espera versão >= do comando':'não'),
  '  projetor_bug: '+c.bugProj,
  '  rebuild: '+(c.rebuild?(c.es?'replay de todos os eventos':'recarrega da tabela (só estado atual)'):'parado'),
  'eventos:',
  '  SaqueRealizado: '+(c.v2?'v2 {valorCentavos}':'v1 {valor}'),
  '  upcaster_v1_v2: '+c.upcaster,
  '# carga (simulação)',
  'comandos_por_s: '+c.taxa,
  'corridas: '+c.conc+'%',
  'eventos_antigos_por_conta: '+c.hist,
  'consultas_auditoria: '+c.audit+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Saldos reais: <b>${CONTAS.map(a=>a+' '+s.saldo[a]).join(', ')}</b>.`+(c.cqrs?` Modelo de leitura: ${CONTAS.map(a=>s.read[a]).join(', ')}.`:''));
  if(P.c.violacao)t.push(`<b>${P.c.violacao}</b> saque(s) aprovados sem saldo: dois comandos leram a mesma versão e os dois gravaram.`);
  if(P.c.conflitos)t.push(`A versão esperada detectou <b>${P.c.conflitos}</b> conflito(s); o segundo comando recarregou e foi rejeitado.`);
  if(c.es)t.push(`Carregar uma conta lê <b>${s.custo}</b> evento(s)${c.snapshot?' (snapshot + cauda)':''}.`);
  if(P.c.velhas)t.push(`<b>${P.c.velhas}</b> leitura(s) não viram o próprio comando (projeção atrasada).`);
  if(P.c.lentas)t.push(`<b>${P.c.lentas}</b> consulta(s) refizeram o estado a partir de muitos eventos: ES sem modelo de leitura.`);
  if(diverg(P))t.push(`<b>${diverg(P)}</b> conta(s) com leitura divergente mesmo com a projeção em dia.`);
  if(P.c.erroProj)t.push(`<b>${P.c.erroProj}</b> evento(s) v1 que o projetor não conseguiu ler.`);
  if(P.c.semHist)t.push(`<b>${P.c.semHist}</b> pergunta(s) de auditoria sem resposta: o CRUD não guarda o passado.`);
  if(s.rb)t.push(`Rebuild em andamento: ${s.rb.i}/${s.rb.lista.length} eventos.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const st=(t,d,foco,caminho,tipo,code)=>({t,d,foco,caminho,tipo,code});

window.TEMA={
id:'cqrs-event-sourcing',titulo:'CQRS e Event Sourcing',curto:'CQRS e ES',alvo:4,
premissa:'Nível assumido: intermediário (JPA, transações e mensageria básica). Domínio fictício: contas de um banco de exemplo. Números do palco são simulação, não benchmark.',
palco,
inicio:{titulo:'Dois padrões diferentes, que muita gente compra juntos sem precisar de nenhum',
 lead:'<b>CQRS</b> separa o modelo que muda o estado (comandos) do modelo que responde perguntas (queries). <b>Event Sourcing</b> guarda a sequência de fatos em vez do estado atual. Dá para usar um sem o outro, os dois ou nenhum. O lab treina a decisão e o preço: lag de projeção, concorrência, snapshots, evolução de eventos e reconstrução.',
 pontos:[['Propriedade a preservar','Nenhum saque sem saldo, leitura que respeita o próprio comando quando o produto exige, e um modelo de leitura que pode ser reconstruído corretamente.'],
  ['O que você vai decidir','CRUD × CQRS sem ES × ES sem CQRS × os dois; snapshot sim ou não; como evoluir eventos já gravados.'],
  ['O que não é este lab','Sagas e Outbox (lab 25), mensageria confiável (lab 24), ledger contábil e conciliação (lab 17), modelagem de agregados (lab 10).'],
  ['Por onde começar','Contexto (6 cenas); depois o preset “Dois aparelhos sacam juntos”.']]},
labIntro:'Mexa nos controles. O palco tem três contas; o modelo de leitura aparece no nó Leitura. “Reconstruir projeção” dispara o replay.',

context:[
 {titulo:'CRUD: simples e suficiente… até o auditor chegar',cfg:{es:false,cqrs:false,audit:30},texto:'O estado atual numa tabela resolve quase tudo. A pergunta “qual era o saldo em 10/11?” não tem resposta: o UPDATE apagou o passado.',olhe:'consultas vermelhas na janela: sem histórico.',foco:['tab','cli']},
 {titulo:'Event Sourcing: o estado é a soma dos fatos',cfg:{es:true,cqrs:false,audit:30,hist:100,snapshot:false},texto:'Cada mudança vira um evento imutável no stream da conta. O passado responde. Mas consultar no modelo de escrita exige refazer o estado a cada leitura.',olhe:'“Eventos lidos por comando” alto e consultas violeta (lentas).',foco:['es','api']},
 {titulo:'Snapshot corta a cauda',cfg:{es:true,cqrs:false,hist:100,snapshot:true},texto:'Um snapshot a cada 10 eventos: carregar a conta lê o snapshot e a cauda. É otimização, não fonte de verdade: dá para jogar fora e recalcular.',olhe:'o custo de carga caindo para no máximo 10.',foco:['snap','api']},
 {titulo:'CQRS: um modelo para ler',cfg:{cqrs:true,lag:3,ryw:false},texto:'Um projetor transforma eventos em um modelo de leitura pronto. Leitura rápida, mas atrasada: o cliente consulta e não vê o próprio saque.',olhe:'“Leituras velhas” subindo.',foco:['proj','read','query']},
 {titulo:'Corrida entre comandos',cfg:{conc:30,versao:false},texto:'Dois aparelhos sacam o saldo inteiro ao mesmo tempo. Os dois leem a mesma versão; sem checagem no append, os dois gravam. CQRS e ES não resolvem concorrência sozinhos.',olhe:'“Saques sem saldo” em vermelho.',foco:['api','es']},
 {titulo:'Bug no projetor e rebuild',cfg:{bugProj:true},texto:'O projetor ignorava saques. Corrigir o código não conserta o que já foi projetado: com eventos guardados, você reconstrói a projeção do zero.',olhe:'“Leitura divergente”; desligue o bug e ligue “Reconstruir projeção”.',foco:['proj','read','es']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['CQRS','<p>Command Query Responsibility Segregation: comandos mudam estado e não retornam dados de consulta; queries leem e não mudam. Pode ser só no código (duas classes, mesmo banco) ou com armazenamento separado e projeção assíncrona.</p><p class="muted">O custo aparece quando o armazenamento é separado: consistência eventual, projetor para operar, rebuild.</p>'],
  ['Event Sourcing','<p>O agregado é persistido como uma sequência de eventos (<code>DepositoRealizado</code>, <code>SaqueRealizado</code>). O estado atual é um <i>fold</i> sobre os eventos. O event store é append-only e garante ordem por stream.</p>'],
  ['Concorrência otimista no append','<p>O comando carrega a conta na versão N e grava com “versão esperada N”. Se outro comando gravou antes, o append falha; recarregue e decida de novo. Em CRUD, o equivalente é <code>@Version</code>.</p>'],
  ['Projeções e replay','<p>Projetores consomem eventos e montam modelos de leitura sob medida. Como os eventos são a fonte de verdade, a projeção pode ser apagada e refeita (replay). O rebuild precisa de tempo, de idempotência e de um plano de troca (blue/green da projeção).</p>'],
  ['Snapshots','<p>Foto do estado na versão N. Carregar = snapshot + eventos depois de N. Útil quando streams ficam longos; desnecessário com streams curtos. Snapshot não substitui os eventos.</p>'],
  ['Evolução de eventos','<p>Eventos gravados não mudam. Estratégias: <b>upcaster</b> (converte v1 → v2 na leitura), evento novo em paralelo (versão no nome/tipo), payload tolerante (campos opcionais), e, em último caso, migração “copy-transform” do stream.</p>'],
  ['CQRS sem ES e ES sem CQRS','<p><b>CQRS sem ES:</b> tabela normal na escrita; read model alimentado por eventos de domínio/CDC; rebuild a partir do estado atual. <b>ES sem CQRS:</b> poucos e simples padrões de leitura por id; carregar o agregado já responde. Raro em sistemas com telas de busca.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['CRUD (nenhum dos dois)','Leituras e escritas parecidas, sem exigência de histórico de mudanças, time pequeno','Auditoria de “como chegou aqui”, leituras muito diferentes da escrita','Simplicidade e consistência imediata × passado perdido no UPDATE'],
   ['CRUD + tabela de auditoria/histórico','Precisa de trilha de mudanças, mas a regra de negócio continua orientada a estado','Precisa reconstruir modelos novos a partir do passado','Pouco custo × histórico secundário, não fonte de verdade'],
   ['CQRS sem ES','Leituras pesadas e com formato diferente (busca, dashboards) e escrita CRUD','Volume baixo e telas simples: lag e projetor sem benefício','Leitura escalável × consistência eventual e projetor para operar'],
   ['ES sem CQRS','Agregados com streams curtos, leitura quase só por id, histórico é requisito','Telas de listagem e busca: replay por consulta','Histórico nativo × consultas caras'],
   ['ES + CQRS','Histórico e auditoria como requisito, vários modelos de leitura, capacidade de reconstruir','Time sem maturidade operacional, domínio CRUD, prazo curto','Poder de reconstrução × evolução de eventos, rebuilds, mais peças']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Leitura que não vê o próprio comando','<p>Projeção assíncrona atrasa. <b>Mitigações:</b> retornar a versão no comando e a consulta esperar versão ≥; UI otimista; ler do modelo de escrita para a tela de confirmação. <b>Observável:</b> lag do projetor (tempo e posição).</p>'],
   ['Rebuild longo','<p>Milhões de eventos podem levar horas. Planeje projeção nova em paralelo, troca atômica e projetor idempotente. Sem isso, “corrigir o bug” vira janela de indisponibilidade.</p>'],
   ['Evento mal desenhado vira dívida eterna','<p>Evento é contrato público e permanente. Nomes técnicos (“ContaAtualizada”) não carregam intenção e dificultam projeções novas. Upcasters se acumulam.</p>'],
   ['Dado pessoal em evento imutável','<p>Pedido de exclusão (LGPD) colide com append-only. Técnicas: guardar PII fora do evento com referência, ou criptografar por titular e descartar a chave (crypto-shredding). Decida antes do primeiro evento.</p>'],
   ['Custo operacional','<p>Event store, projetores, monitoramento de lag, versionamento de eventos, ferramentas de replay: é infraestrutura e conhecimento a manter.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual desenho?',itens:[
   ['Cadastro de agências: 300 linhas, editado uma vez por mês','CRUD','Nenhum padrão paga o próprio custo aqui.'],
   ['Extrato com saldo em qualquer data e trilha de quem fez o quê','ES (+ CQRS para o extrato)','O histórico é o produto; o extrato é uma projeção.'],
   ['Catálogo de produtos com busca facetada pesada, escrita simples','CQRS sem ES','Leitura em outro formato (índice de busca); escrita continua CRUD.'],
   ['Cálculo de limite de crédito com regras que mudam e precisam ser reaplicadas ao passado','ES + CQRS','Reprocessar fatos com a regra nova exige os fatos.'],
   ['Configuração de feature flags','CRUD + histórico','Auditoria simples basta.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',itens:[
   ['Problem Statement','<p>O serviço de contas de um banco fictício precisa aprovar saques sem saldo negativo, mostrar extrato com saldo em qualquer data e suportar telas de consulta com volume muito maior que o de escrita.</p>'],
   ['Requirements','<p><b>Funcionais:</b> depositar, sacar, consultar saldo e extrato por período, responder “saldo em D”. <b>Não funcionais:</b> invariante de saldo forte na escrita; leitura p99 baixa; consistência eventual aceitável no extrato com read-your-writes na tela de confirmação; reconstrução de projeções sem parar a escrita.</p>'],
   ['Constraints','<p>Escrita por conta é sequencial (stream por conta); dado pessoal sujeito a LGPD; time com experiência em Spring/JPA.</p>'],
   ['Capacity Estimation','<p><b>Premissas hipotéticas:</b> 1 milhão de contas, 20 eventos por conta/mês, evento de 500 B, leitura 10× a escrita.</p><p>Eventos/mês: 1.000.000 × 20 = 20 milhões → 20.000.000 × 500 B ≈ 10 GB/mês ≈ 120 GB/ano. Escrita média: 20.000.000 / (30 × 86.400) ≈ 7,7 eventos/s; leitura ≈ 77/s. Stream por conta cresce 240 eventos/ano → snapshot a cada 100 mantém a carga ≤ 100 eventos. Rebuild completo de 1 ano a 5.000 eventos/s (premissa a medir): 240.000.000 / 5.000 ≈ 48.000 s ≈ 13 h → precisa de rebuild em paralelo e troca.</p>'],
   ['Architecture','<p>API de comandos → agregado Conta (carrega snapshot + cauda) → append com versão esperada → event store → projetores (saldo, extrato, busca) → APIs de consulta. Publicação para outros serviços via assinatura do event store ou Outbox.</p>'],
   ['Communication','<p>Comando síncrono (o cliente precisa saber se o saque foi aprovado). Projeções assíncronas. Outros serviços recebem eventos de integração, não os eventos internos do agregado.</p>'],
   ['Data Strategy','<p>Stream por conta; eventos com tipo, versão de schema, timestamp e id de correlação; PII fora do payload ou cifrada por titular; snapshots descartáveis; read models recriáveis.</p>'],
   ['Failure Analysis','<p>Conflito de versão → recarrega e decide. Projetor cai → lag cresce, escrita segue. Bug de projeção → rebuild. Evento v1 ilegível → upcaster. Event store indisponível → comandos param (é a fonte de verdade).</p>'],
   ['Scalability','<p>Escrita escala por stream (contas independentes); conta muito ativa vira gargalo serial. Leitura escala por réplica de read model.</p>'],
   ['Security','<p>Event store só aceita append do serviço dono; leitura de streams restrita; auditoria imutável é ativo de segurança; crypto-shredding para exclusão.</p>'],
   ['Decision Record (ADR curto)','<p><b>Decisão:</b> ES + CQRS para Conta (histórico é requisito); CRUD para cadastros. <b>Consequências:</b> consistência eventual nas telas, rebuild planejado, versionamento de eventos. <b>Revisar se:</b> o requisito de histórico cair ou o time não sustentar a operação.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','CRUD','CQRS sem ES','ES + CQRS'],rows:[['Histórico como fonte','Não','Não','Sim'],['Consistência da leitura','Imediata','Eventual','Eventual'],['Reconstruir modelo novo do passado','Não','Só do estado atual','Sim'],['Peças para operar','1','2–3','4+']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['CQRS × Event Sourcing','CQRS separa leitura de escrita; ES muda como a escrita persiste. São independentes.'],
  ['Evento de domínio × evento de integração','O primeiro é interno ao agregado e pode mudar com o modelo; o segundo é contrato com outros serviços.'],
  ['Event store × Kafka','Kafka é log particionado sem concorrência otimista por stream nem leitura eficiente de um agregado; event stores oferecem append com versão esperada por stream.'],
  ['Snapshot × read model','Snapshot acelera a carga do agregado (escrita); read model atende consultas.'],
  ['Rebuild × rollback','Rebuild refaz a projeção a partir dos fatos; não desfaz fatos.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026 (consultado em 06/12/2026)',head:['Item','Estado','Fonte'],rows:[
  ['KurrentDB','Novo nome do EventStoreDB; a 25.0 (mar/2025) foi a primeira release com o nome novo',lnk('kurrent.io','https://kurrentdb.kurrent.io/releases/kurrentdb/25-0/')],
  ['Bibliotecas Java','Axon Framework é a opção mais conhecida no ecossistema Spring; também é comum ES “caseiro” sobre Postgres (tabela de eventos com UNIQUE(stream, versão))','de memória; confira a versão atual'],
  ['Padrões de referência','Descrições de Fowler e Microsoft Learn (CQRS, Event Sourcing) continuam a base conceitual',lnk('martinfowler.com','https://martinfowler.com/bliki/CQRS.html')]]}],

passosCfg:{},
passos:[
 {titulo:'Comando com Event Sourcing',intro:'Quem envia → quem recebe, e o que trafega.',passos:[
  st('Cliente envia comando','Sacar(conta A1, 50). Comando expressa intenção.',['cli','api'],['cli','api']),
  st('Carrega o agregado','Snapshot da versão 40 + eventos 41..43.',['snap','api','es'],['snap','api'],'mid'),
  st('Decide','Saldo 120 ≥ 50: emite SaqueRealizado.',['api'],null,'ok','List<Evento> decidir(Sacar c){\n  if (saldo < c.valor()) throw new SaldoInsuficiente();\n  return List.of(new SaqueRealizado(c.conta(), c.valor()));\n}'),
  st('Append com versão esperada','Grava na versão 44 só se a atual ainda for 43.',['api','es'],['api','es'],'ok','INSERT INTO evento(stream, versao, tipo, payload)\nVALUES (\'conta-A1\', 44, \'SaqueRealizado\', ...);\n-- UNIQUE(stream, versao): se outro gravou a 44, falha')]},
 {titulo:'Corrida e versão esperada',passos:[
  st('Dois comandos leem v43','Os dois veem saldo 120 e querem sacar 120.',['api','es'],['es','api']),
  st('Primeiro grava v44','Saldo vai a 0.',['api','es'],['api','es']),
  st('Segundo tenta v44','Conflito: a versão esperada não bate.',['api'],['api','es'],'fail'),
  st('Recarrega e decide de novo','Saldo 0 < 120: rejeita.',['api','cli'],['api','cli'],'mid')]},
 {titulo:'Projeção e read-your-writes',passos:[
  st('Evento publicado','O projetor lê a partir da sua posição (checkpoint).',['es','proj'],['es','proj']),
  st('Atualiza o read model','UPDATE saldo_view; grava checkpoint na mesma transação.',['proj','read'],['proj','read'],'ok','@Transactional\nvoid on(SaqueRealizado e, long posicao){\n  view.debitar(e.conta(), e.valor());\n  checkpoint.salvar("saldo_view", posicao);\n}'),
  st('Consulta com versão mínima','A tela de confirmação passa a versão 44; a query espera o read model chegar lá (com timeout).',['cli','query','read'],['cli','query','read'],'mid')]},
 {titulo:'Rebuild com upcaster',passos:[
  st('Nova projeção vazia','extrato_view_v2 criada ao lado da antiga.',['proj','read']),
  st('Replay desde o início','Lê todos os eventos em ordem.',['es','proj'],['es','proj'],'mid'),
  st('Upcaster converte v1','SaqueRealizado v1 {valor} → v2 {valorCentavos}.',['upc','proj'],['es','upc','proj'],'mid','Evento upcast(Evento e){\n  if (e.tipo().equals("SaqueRealizado") && e.versao()==1)\n    return e.comPayload(Map.of("valorCentavos", e.get("valor")*100)).comVersao(2);\n  return e;\n}'),
  st('Alcança o fim e troca','Quando o lag zera, a API passa a ler a v2; a antiga é removida depois.',['read','query'])]}],

cenarios:[
 Q('Dois aparelhos sacam o saldo inteiro ao mesmo tempo, sem versão esperada. O que acontece?',['Um é rejeitado','Os dois são aprovados e o saldo fica negativo','O event store serializa e rejeita sozinho','O projetor corrige'],1,
  'Os dois comandos leem a mesma versão e decidem com o mesmo saldo. Sem checagem no append (ou @Version), os dois gravam.',
  {titulo:'Saque duplo',situacao:'30% dos comandos são pares simultâneos; sem versão esperada.',skill:'eventstore',setup:{conc:30,versao:false},rotulo:'sem versão',ate:P=>(P.c.violacao||0)>=1,tempo:10,resultado:P=>`${P.c.violacao||0} saque(s) sem saldo; saldos ${CONTAS.map(a=>P.s.saldo[a]).join(', ')}.`,
   erros:['Achar que Event Sourcing evita concorrência por ser append-only.','Confiar no projetor para “perceber” o saldo negativo.']}),
 Q('Projetor com 3 s de atraso e consulta sem espera. O cliente saca e consulta. O que vê?',['O saldo novo','O saldo antigo, sem o próprio saque','Um erro','O saldo dobrado'],1,
  'A projeção ainda não processou o evento. Consistência eventual aparece como “meu saque sumiu”.',
  {titulo:'Leitura velha',situacao:'Atraso do projetor 3 s; a consulta lê o que houver.',skill:'separacao',setup:{lag:3,ryw:false},rotulo:'projetor atrasado',ate:P=>(P.c.velhas||0)>=3,tempo:10,resultado:P=>`${P.c.velhas||0} leitura(s) velhas em ${P.c.consultas||0}.`,
   erros:['Resolver aumentando a frequência de polling da tela.','Achar que CQRS exige consistência eventual em toda tela.']}),
 Q('Conta com 250 eventos e sem snapshot. Quantos eventos cada comando lê?',['1','~10','~250 e crescendo','0'],2,
  'Sem snapshot, carregar o agregado relê o stream inteiro. Com snapshot a cada 10, lê no máximo 10.',
  {titulo:'Stream longo',situacao:'250 eventos antigos por conta; snapshot desligado.',skill:'snapshot',setup:{hist:250,snapshot:false},rotulo:'sem snapshot',ate:P=>P.s.custo>=250,tempo:8,resultado:P=>`Último comando leu ${P.s.custo} eventos.`,
   erros:['Colocar snapshot em todo agregado “por via das dúvidas”.','Tratar o snapshot como fonte de verdade.']}),
 Q('O projetor ignorava saques. Você corrige o código (desliga o bug). A divergência some?',['Sim, imediatamente','Não: o que já foi projetado continua errado até um rebuild','Some depois de 10 s','Só se apagar os eventos'],1,
  'A correção vale para eventos novos. O estado já projetado precisa de replay.',
  {titulo:'Corrigir não basta',situacao:'O projetor rodou com bug nos primeiros 5 s; aí entra o deploy da correção, sem rebuild.',skill:'projecao',setup:{bugAte:5},rotulo:'bug até 5 s, depois corrigido',ate:P=>P.t>8&&diverg(P)>=1,tempo:12,resultado:P=>`Contas divergentes: ${diverg(P)}.`,
   erros:['Fazer UPDATE manual no read model.','Esquecer que o checkpoint do projetor também precisa voltar ao início.']}),
 Q('Eventos v2 com campo renomeado; o rebuild roda sem upcaster sobre 50 eventos v1 por conta. O que aparece?',['Rebuild limpo','Falhas no projetor para cada evento v1 e projeção incompleta','O event store converte sozinho','Nada: v1 e v2 são iguais'],1,
  'O projetor novo espera v2. Eventos antigos não mudam: alguém precisa converter na leitura.',
  {titulo:'Replay quebra na v1',situacao:'v2 em produção, upcaster desligado, rebuild ligado.',skill:'evolucao',setup:{v2:true,upcaster:false,hist:50,rebuild:true},rotulo:'sem upcaster',ate:P=>(P.c.erroProj||0)>=20,tempo:10,resultado:P=>`${P.c.erroProj||0} evento(s) v1 ilegíveis no replay.`,
   erros:['Reescrever eventos antigos no lugar.','Achar que só o fluxo novo importa: o replay passa por todo o passado.']}),
 Q('CRUD e 30% das consultas são de auditoria (“saldo em 10/11”). O que acontece com elas?',['Respondidas pelo log da aplicação','Sem resposta: o estado anterior foi sobrescrito','Lentas, mas corretas','Respondidas pelo read model'],1,
  'CRUD guarda só o estado atual. Se o histórico é requisito, ele precisa ser fonte (ES) ou ao menos uma trilha confiável.',
  {titulo:'Auditoria em CRUD',situacao:'Persistência CRUD, consultas de auditoria chegando.',skill:'escolha',setup:{es:false,audit:30},rotulo:'CRUD',ate:P=>(P.c.semHist||0)>=3,tempo:10,resultado:P=>`${P.c.semHist||0} pergunta(s) de auditoria sem resposta.`,
   erros:['Usar log de aplicação como fonte de auditoria.','Adotar ES inteiro quando uma tabela de histórico bastaria.']}),
 Q('ES sem CQRS, contas com 100 eventos, sem snapshot. E as consultas de saldo?',['Rápidas','Lentas: cada consulta refaz o estado','Velhas','Divergentes'],1,
  'Sem modelo de leitura, a consulta carrega o agregado como um comando. Funciona com streams curtos e leitura por id.',
  {titulo:'ES sem CQRS',situacao:'Leitura no modelo de escrita, 100 eventos por conta, sem snapshot.',skill:'escolha',setup:{cqrs:false,hist:100,snapshot:false},rotulo:'ES sem CQRS',ate:P=>(P.c.lentas||0)>=4,tempo:8,resultado:P=>`${P.c.lentas||0} consulta(s) lentas.`,
   erros:['Achar que ES obriga CQRS.','Achar que ES sem CQRS serve para telas de busca.']})],

skills:[
 {id:'separacao',nome:'Comandos, queries e consistência eventual',curto:'CQRS',
  main:Q('Projetor com 3 s de atraso e a consulta esperando a versão do comando. O que o cliente vê?',['Saldo antigo','O saldo com o próprio saque, depois de uma pequena espera','Erro'],1,'Read-your-writes: a consulta sabe a versão mínima.',
   {setup:{lag:3,ryw:true},rotulo:'consulta espera versão',ate:P=>(P.c.esperas||0)>=3,tempo:10,resultado:P=>`${P.c.esperas||0} consulta(s) esperaram; ${P.c.velhas||0} velhas.`}),
  nar:Q('Num CQRS com projeção assíncrona, a leitura é…',['Sempre imediata','Eventualmente consistente','Transacional com o comando'],1,'O projetor roda depois do commit.'),
  devil:Q('Então coloco o projetor na mesma transação do comando e acabo com o lag. Bom?',['Ótimo, sem custo','Funciona para um read model no mesmo banco, mas acopla a escrita à projeção: projeção lenta ou quebrada derruba comandos','Impossível'],1,'Projeção síncrona é uma opção legítima com custo claro.'),
  explica:'CQRS separa responsabilidades. Com armazenamento separado e projeção assíncrona, a leitura fica <b>eventualmente consistente</b>. Onde o usuário precisa ver o próprio comando, use <b>versão mínima</b> na consulta, UI otimista ou leitura do modelo de escrita naquela tela.',
  reteste:Q('Qual métrica mostra que o read model está atrasado?',['CPU do event store','Lag do projetor (posição/tempo)','Quantidade de comandos'],1,'Diferença entre a última posição do store e o checkpoint do projetor.'),
  tarefa:{texto:'Com o projetor <b>3 s atrasado</b>, faça <b>12 consultas</b> sem <b>nenhuma leitura velha</b>.',setup:{lag:3,ryw:false},restricao:c=>c.lag>=3&&c.cqrs,check:P=>(P.c.consultas||0)>=12&&!(P.c.velhas),
   dica:'O atraso é dado. O que a consulta pode saber sobre o comando? Reinicie o palco depois.',ok:'Consistência eventual com read-your-writes onde importa.'}},
 {id:'eventstore',nome:'Event store e concorrência',curto:'Event store',
  main:Q('Corridas a 30% com versão esperada no append. O que acontece com o segundo saque?',['Aprovado','Conflito, recarrega e é rejeitado','Some'],1,'A versão esperada detecta que outro gravou antes.',
   {setup:{conc:30,versao:true},rotulo:'versão esperada',ate:P=>(P.c.conflitos||0)>=1,tempo:10,resultado:P=>`${P.c.conflitos||0} conflito(s); ${P.c.violacao||0} saques sem saldo.`}),
  nar:Q('Event store é…',['Uma tabela que se atualiza','Append-only, ordenado por stream','Um cache'],1,'Fatos não mudam.'),
  devil:Q('Append-only não tem UPDATE, então não tem corrida, certo?',['Certo','Errado: a corrida está na decisão baseada em estado lido; sem versão esperada, dois appends válidos violam a invariante','Certo se for Kafka'],1,'Concorrência é sobre decidir com dado velho.'),
  explica:'O event store guarda fatos por stream, em ordem. A invariante (saldo ≥ 0) é decidida no comando a partir do estado lido. <b>Versão esperada</b> no append (ou UNIQUE(stream, versão)) impede que duas decisões sobre a mesma versão sejam gravadas.',
  reteste:Q('Em CRUD com JPA, o equivalente à versão esperada é…',['@Transactional','@Version','@Cacheable'],1,'Lock otimista.'),
  tarefa:{texto:'Com <b>30% de corridas</b>, aceite <b>12 comandos</b> sem <b>nenhum saque sem saldo</b>, mostrando pelo menos <b>1 conflito detectado</b>.',setup:{conc:30,versao:false},restricao:c=>c.conc>=30,check:P=>(P.c.cmds||0)>=12&&!(P.c.violacao)&&(P.c.conflitos||0)>=1,
   dica:'O problema está na hora de gravar. Reinicie o palco depois.',ok:'A invariante ficou no lado da escrita, protegida por concorrência otimista.'}},
 {id:'projecao',nome:'Projeções e rebuild',curto:'Projeções',
  main:Q('Projetor com bug ignorando saques. O que acontece com o modelo de leitura?',['Fica certo','Diverge do saldo real a cada saque','Trava'],1,'O read model é tão bom quanto o projetor.',
   {setup:{bugProj:true},rotulo:'projetor com bug',ate:P=>diverg(P)>=1,tempo:10,resultado:P=>`Contas divergentes: ${diverg(P)}.`}),
  nar:Q('Com ES, como corrigir um read model errado?',['UPDATE manual','Corrigir o projetor e reconstruir pelo replay','Apagar eventos'],1,'Eventos são a fonte; projeção é derivada.'),
  devil:Q('Sem ES (CQRS sem ES) não dá para reconstruir nada, certo?',['Certo','Dá para reconstruir o estado atual a partir da tabela de escrita; o que se perde é o histórico','Certo, nunca'],1,'Nuance importante para não superestimar ES.'),
  explica:'Projeção é <b>derivada</b>: pode ser apagada e refeita. Corrigir o bug vale para eventos novos; o passado exige <b>rebuild</b> (replay), idealmente numa projeção nova em paralelo com troca ao alcançar o fim. Projetor idempotente com checkpoint na mesma transação.',
  reteste:Q('Durante o rebuild, a API de leitura deve…',['Ler a projeção pela metade','Continuar na antiga até a nova alcançar o fim','Ficar fora do ar sempre'],1,'Blue/green de projeção.'),
  tarefa:{texto:'O projetor tem bug. Deixe o modelo de leitura <b>sem divergência</b> com <b>10 comandos</b> aceitos e pelo menos <b>1 rebuild</b> feito.',setup:{bugProj:true},check:P=>(P.c.cmds||0)>=10&&diverg(P)===0&&(P.c.rebuilds||0)>=1&&!P.cfg.bugProj,
   dica:'Duas mudanças, em ordem. Reinicie o palco se precisar.',ok:'Correção para o futuro e replay para o passado.'}},
 {id:'snapshot',nome:'Snapshots e custo de carga',curto:'Snapshots',
  main:Q('Conta com 250 eventos, snapshot a cada 10. Quantos eventos o comando lê?',['250','No máximo 10','0'],1,'Snapshot + cauda.',
   {setup:{hist:250,snapshot:true},rotulo:'com snapshot',ate:P=>(P.c.cmds||0)>=4,tempo:8,resultado:P=>`Último comando leu ${P.s.custo} eventos.`}),
  nar:Q('Snapshot é…',['Fonte de verdade','Otimização descartável da carga do agregado','O read model'],1,'Pode ser apagado e recalculado.'),
  devil:Q('Então snapshot em todos os agregados desde o primeiro dia?',['Sim','Não: com streams curtos não há ganho e você ganha mais uma coisa para versionar e invalidar','Sim, é obrigatório em ES'],1,'Meça o tamanho dos streams antes.'),
  explica:'Carregar o agregado custa proporcional ao tamanho do stream. <b>Snapshot</b> a cada N eventos limita a carga a ~N. Só vale quando streams ficam longos; muitos domínios resolvem melhor fechando streams (ex.: um stream por período contábil).',
  reteste:Q('Uma alternativa a snapshot em contas antigas é…',['Apagar eventos','Fechar o stream por período e abrir outro com saldo inicial','Cache HTTP'],1,'“Closing the books”.'),
  tarefa:{texto:'Com <b>200 eventos antigos</b> por conta, aceite <b>8 comandos</b> sem que nenhum leia <b>mais de 20 eventos</b>.',setup:{hist:200,snapshot:false},restricao:c=>c.hist>=200&&c.es,check:P=>(P.c.cmds||0)>=8&&P.s.maxCusto<=20,
   dica:'O histórico é dado; o custo de carga não precisa ser. Reinicie o palco depois.',ok:'Carga limitada sem apagar o histórico.'}},
 {id:'evolucao',nome:'Evolução de eventos',curto:'Evolução',
  main:Q('Rebuild com eventos v1 antigos, v2 em produção e upcaster ligado. E o projetor?',['Falha nos v1','Lê tudo: o upcaster converte v1 em v2','Ignora os v1'],1,'Conversão na leitura, eventos intactos.',
   {setup:{v2:true,upcaster:true,hist:50,rebuild:true},rotulo:'com upcaster',ate:P=>(P.c.rebuilds||0)>=1,tempo:12,resultado:P=>`${P.c.erroProj||0} falhas; rebuilds concluídos: ${P.c.rebuilds||0}.`}),
  nar:Q('Eventos já gravados podem ser editados para o schema novo?',['Sim, é o normal','Não no fluxo normal: são imutáveis; converta na leitura','Só em produção'],1,'Imutabilidade é o contrato.'),
  devil:Q('Mais simples: versionar o tipo (SaqueRealizadoV2) e o projetor tratar os dois. Sempre melhor que upcaster?',['Sim, sempre','Funciona, mas espalha versões por todo consumidor; upcaster centraliza a conversão. Depende de quantos consumidores existem','Nunca funciona'],1,'Trade-off entre centralizar e explicitar.'),
  explica:'Eventos gravados não mudam. Opções: <b>upcaster</b> (v1 → v2 na leitura, centralizado), <b>tipo novo</b> tratado por todos, <b>payload tolerante</b> (campos opcionais com default) e, raramente, <b>copy-transform</b> do store. O replay passa pelo passado inteiro: teste rebuild com eventos antigos reais no CI.',
  reteste:Q('Onde o problema de evolução costuma aparecer primeiro?',['No fluxo novo','No replay/rebuild, que lê eventos antigos','No snapshot'],1,'O fluxo novo só vê v2.'),
  tarefa:{texto:'Com a <b>v2 em produção</b> e <b>30 eventos v1</b> por conta, conclua <b>1 rebuild</b> sem <b>falhas no projetor</b> e sem <b>divergência</b>, com <b>6 comandos</b> aceitos.',setup:{v2:true,upcaster:false,hist:30,rebuild:false},restricao:c=>c.v2&&c.hist>=30,check:P=>(P.c.rebuilds||0)>=1&&!(P.c.erroProj)&&diverg(P)===0&&(P.c.cmds||0)>=6,
   dica:'O replay vai ler o passado. Prepare a leitura antes de disparar e reinicie o palco.',ok:'Passado convertido na leitura, eventos intactos.'}},
 {id:'escolha',nome:'CQRS, ES, ambos ou nenhum',curto:'Decisão',
  main:Q('CRUD com 30% de consultas de auditoria. Elas…',['São respondidas','Ficam sem resposta','Ficam lentas'],1,'O UPDATE apagou o passado.',
   {setup:{es:false,audit:30},rotulo:'CRUD',ate:P=>(P.c.semHist||0)>=2,tempo:8,resultado:P=>`${P.c.semHist||0} sem resposta.`}),
  nar:Q('CQRS e Event Sourcing são…',['O mesmo padrão','Independentes: dá para usar um sem o outro','Obrigatoriamente juntos'],1,'Decisões separadas.'),
  devil:Q('Todo sistema bancário deveria usar ES + CQRS, certo?',['Certo','Não: cadastro de agências, parâmetros e muitos CRUDs não pagam o custo; decida por agregado','Certo, por regulação'],1,'Decisão por contexto, não por empresa.'),
  explica:'Decida por requisito: <b>histórico como fonte</b> e reprocessamento → ES; <b>leituras muito diferentes</b> da escrita ou com volume alto → CQRS; nenhum dos dois → CRUD (talvez com tabela de histórico). Decida por bounded context/agregado, não para a empresa toda.',
  reteste:Q('Busca facetada pesada, escrita simples, sem exigência de histórico:',['ES + CQRS','CQRS sem ES','ES sem CQRS'],1,'Índice de busca alimentado pela escrita.'),
  tarefa:{texto:'Requisito novo: <b>auditoria</b> (25% das consultas) em contas com <b>100 eventos</b>. Atenda <b>12 consultas</b> sem <b>nenhuma sem histórico</b>, <b>nenhuma lenta</b> e <b>nenhuma velha</b>.',setup:{es:false,cqrs:false,hist:100,audit:25},restricao:c=>c.audit>=25&&c.hist>=100,check:P=>(P.c.consultas||0)>=12&&!(P.c.semHist)&&!(P.c.lentas)&&!(P.c.velhas),
   dica:'Dois requisitos, duas decisões. Reinicie o palco depois.',ok:'ES pelo histórico, CQRS pela leitura rápida, read-your-writes onde importa.'}}],

diagnostico:[
 Q('CQRS exige Event Sourcing?',['Sim','Não','Só com Kafka','Não sei'],1,'',{skill:'escolha'}),
 Q('Dois comandos leram a versão 7 da conta. Quem impede a dupla aprovação?',['O projetor','Versão esperada no append','O snapshot','Não sei'],1,'',{skill:'eventstore'}),
 Q('Snapshot serve para…',['Consultas de tela','Acelerar a carga do agregado','Auditoria','Não sei'],1,'',{skill:'snapshot'}),
 Q('Corrigiu o bug do projetor. O read model já errado…',['Se corrige sozinho','Precisa de rebuild','Precisa apagar eventos','Não sei'],1,'',{skill:'projecao'}),
 Q('Evento v1 gravado e schema novo v2. O caminho usual é…',['Editar o evento','Upcaster na leitura','Ignorar v1','Não sei'],1,'',{skill:'evolucao'})],

final:{pergunta:Q('Olhe o palco: CRUD, saques duplos, projetor com bug e atraso, v2 sem upcaster e auditor chegando. O que vem <b>primeiro</b>?',['Snapshot','Garantir a invariante de saldo (versão esperada) antes de qualquer melhoria de leitura','Rebuild','Aumentar o atraso'],1,'Dinheiro errado na escrita não se conserta com projeção.',
  {setup:{es:false,cqrs:true,versao:false,conc:20,snapshot:false,hist:100,ryw:false,lag:2,bugProj:true,v2:true,upcaster:false,audit:20},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Com <b>20% de corridas</b>, <b>100 eventos</b> por conta, <b>v2</b> em produção e <b>20% de auditoria</b>: <b>15 comandos</b> sem saque sem saldo, <b>zero</b> leituras velhas, sem histórico ou divergentes, <b>1 rebuild</b> sem falha e nenhum comando lendo <b>mais de 20 eventos</b>. Reinicie o palco depois de arrumar.',
  setup:{es:false,cqrs:true,versao:false,conc:20,snapshot:false,hist:100,ryw:false,lag:2,bugProj:true,v2:true,upcaster:false,audit:20},restricao:c=>c.conc>=20&&c.hist>=100&&c.v2&&c.audit>=20,
  check:P=>(P.c.cmds||0)>=15&&!(P.c.violacao)&&!(P.c.velhas)&&!(P.c.semHist)&&diverg(P)===0&&!(P.c.erroProj)&&(P.c.rebuilds||0)>=1&&P.s.maxCusto<=20,
  dica:'Escrita (persistência, concorrência, snapshot), depois leitura (espera, bug, upcaster, rebuild).',ok:'Invariante na escrita, histórico como fonte, leitura rápida e reconstruível.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Exemplos fictícios.',itens:[
  ['Case 1 · ES num cadastro','<p><b>Contexto.</b> Time adota ES no cadastro de agências “para ter auditoria”. <b>Problema.</b> Projetores, upcasters e rebuild para 300 linhas. <b>Decisão revista.</b> CRUD + tabela de histórico. <b>Aprendizado.</b> Requisito de auditoria nem sempre é requisito de ES.</p>'],
  ['Case 2 · “Meu Pix sumiu”','<p><b>Contexto.</b> Extrato via projeção assíncrona; picos geram 5 s de lag. <b>Problema.</b> Reclamações de transação “sumida”. <b>Solução.</b> Comando retorna versão; tela de confirmação espera versão ≥ com timeout curto; extrato completo segue eventual. <b>Alternativa considerada.</b> Projeção síncrona (descartada: acoplaria a escrita).</p>'],
  ['Case 3 · Regra de limite muda e precisa valer para o passado','<p><b>Contexto.</b> Nova regra de limite de crédito usa os últimos 12 meses de movimentação. <b>Com ES:</b> projeção nova a partir dos eventos, rebuild em paralelo, troca. <b>Sem ES:</b> só há o estado atual; seria preciso um backfill a partir de extratos e logs (lab 33). <b>Aprendizado.</b> ES compra a capacidade de responder perguntas que você ainda não fez — e cobra por isso.</p>']]}]},
 {tipo:'grupo',titulo:'Banca: o arquiteto pergunta',blocos:[{tipo:'revelar',intro:'Responda antes de abrir.',itens:[
  ['Por que não Kafka como event store?','Kafka não oferece append com versão esperada por stream nem leitura eficiente de uma conta; serve para distribuir eventos de integração.','Confusões comuns.','E com compacted topics?'],
  ['Como apagar dados pessoais num store imutável?','PII fora do evento ou crypto-shredding por titular.','Falhas e custos.','E os backups?'],
  ['Quanto tempo leva um rebuild?','Depende do volume; estime com premissas e meça. Planeje projeção paralela e troca.','Capacity Estimation do dossier.','E se o rebuild demorar mais que a retenção do lag aceitável?'],
  ['Onde fica a invariante de saldo?','No comando, com versão esperada; nunca na projeção.','Prova “Event store e concorrência”.','E invariantes entre contas?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Comando × query · estado × fatos · transação local'],['Dependentes','Event store · versão esperada · projeção · consistência eventual'],['Avançados','Snapshot · rebuild paralelo · upcaster · crypto-shredding'],['Próximos','Lab 10 DDD Tático · lab 17 Ledger · lab 24 Mensageria · lab 34 Workflows']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Stream','Sequência de eventos de um agregado.'],['Projeção','Modelo derivado dos eventos para leitura.'],['Checkpoint','Posição até onde o projetor processou.'],['Upcaster','Conversor de versão de evento na leitura.'],['Read-your-writes','Garantia de que o autor vê o próprio comando.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Martin Fowler: CQRS','https://martinfowler.com/bliki/CQRS.html'),lnk('Martin Fowler: Event Sourcing','https://martinfowler.com/eaaDev/EventSourcing.html'),lnk('Microsoft Learn: Event Sourcing pattern','https://learn.microsoft.com/azure/architecture/patterns/event-sourcing'),lnk('KurrentDB 25.0','https://kurrentdb.kurrent.io/releases/kurrentdb/25-0/')]}]
};
})();
