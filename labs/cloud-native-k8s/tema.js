/* Tema: Cloud native, Docker e Kubernetes — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const ALOC=8000,MAXR=8,BOOT=3,SEG=15; // 2 nós × 4 vCPU alocáveis; boot do Spring ~45 s; bloco = 15 s
const cap=c=>c.cpuReq/2;                // req/s por pod no request de CPU (2 ms de CPU por req, hipotético)
const pull=c=>c.multistage?1:5;         // blocos para baixar a imagem num nó sem cache
const heap=c=>c.jvmCiente?Math.round(c.memLim*.7):1024;
const usoMem=c=>heap(c)+200;            // heap + metaspace, threads, buffers (hipotético)

/* ---------- simulação determinística: cada bloco = 15 s ---------- */
function novoPod(P,st){const s=P.s,c=P.cfg;const usado=s.pods.reduce((a,p)=>a+c.cpuReq,0);
 const p={id:s.nid++,v:s.ver,st:usado+c.cpuReq>ALOC?'pend':st||'pull',t:pull(c),bootEl:0,readyFor:0,k:0};
 if(p.st==='pend')P.log('pending',{pod:p.id});s.pods.push(p);P.path(['reg','nos'],c.multistage?'ok':'mid');return p}
function reiniciar(P,p,motivo){const s=P.s;p.k++;p.st='crash';p.t=Math.min(8,2**(p.k-1));P.count(motivo==='oom'?'rOOM':'rLive');
 P.log('restart',{pod:p.id,motivo,backoff:p.t*SEG+'s'});P.send('kubelet','pods','fail')}
function bloco(P){const c=P.cfg,s=P.s;s.b++;
 if(s.b===3){s.ver=2;s.rolling=true;P.log('rollout',{de:'v1',para:'v2'})}
 // HPA (alvo 70% do request de CPU)
 const prontos=s.pods.filter(p=>p.st==='ready');
 if(c.hpa){const nR=prontos.length;let d=nR?Math.ceil(nR*s.util/.7):s.R;d=Math.max(c.minRep,Math.min(MAXR,d));
  if(d>s.R){s.R=d;s.down=0;P.send('hpa','pods','mid')}else if(d<s.R){s.down++;if(s.down>=4){s.R=d;s.down=0}}else s.down=0}
 else s.R=c.minRep;
 // reconciliação do Deployment (rolling: maxSurge 1, maxUnavailable 0)
 const velhos=()=>s.pods.filter(p=>p.v<s.ver);
 if(s.rolling&&velhos().length&&!s.pods.some(p=>p.v===s.ver&&p.st!=='ready'&&p.surge)){const p=novoPod(P);p.surge=true}
 const alvo=s.R+(s.rolling&&velhos().length?1:0);
 while(s.pods.length<alvo)novoPod(P);
 while(s.pods.length>alvo){const i=s.pods.findIndex(p=>p.st!=='ready');s.pods.splice(i>=0?i:0,1)}
 // ciclo de vida dos pods
 for(const p of s.pods){
  if(p.st==='pend'){const usado=s.pods.filter(q=>q.st!=='pend').length*c.cpuReq;if(usado+c.cpuReq<=ALOC){p.st='pull';p.t=pull(c)}}
  else if(p.st==='pull'){if(--p.t<=0){p.st='boot';p.t=BOOT;p.bootEl=0}}
  else if(p.st==='boot'){p.bootEl++;if(!c.startup&&p.bootEl>=2){reiniciar(P,p,'liveness');continue}if(--p.t<=0){p.st='ready';p.readyFor=0;P.send('kubelet','pods','ok')}}
  else if(p.st==='crash'){if(--p.t<=0){p.st='boot';p.t=BOOT;p.bootEl=0}}
  else if(p.st==='ready'){p.readyFor++;
   if(usoMem(c)>c.memLim&&p.readyFor>=2&&c.carga>0)reiniciar(P,p,'oom');
   else if(c.livenessDep&&c.dbLento&&p.readyFor>=1)reiniciar(P,p,'liveness')}}
 // rollout: cada pod novo pronto substitui um velho
 if(s.rolling){const novosProntos=s.pods.filter(p=>p.v===s.ver&&p.st==='ready'&&p.surge);
  for(const p of novosProntos){p.surge=false;const vs=velhos();if(vs.length){const i=s.pods.indexOf(vs.find(q=>q.st==='ready')||vs[0]);s.pods.splice(i,1)}}
  if(!velhos().length){s.rolling=false;s.rolloutOk=s.b;P.log('rollout-concluido',{b:s.b})}}
 // tráfego
 const rd=s.pods.filter(p=>p.st==='ready'),bt=s.pods.filter(p=>p.st==='boot');
 const alvos=c.readiness?rd.length:rd.length+bt.length;let err=0;
 if(!alvos)err=c.carga;else{const sh=c.carga/alvos;if(!c.readiness)err+=sh*bt.length;if(sh>cap(c))err+=(sh-cap(c))*rd.length}
 s.util=rd.length?c.carga/(rd.length*cap(c)):2;
 err=Math.round(err*SEG);if(err)P.count('erros',err);
 const k=err?'fail':c.dbLento?'mid':'ok';P.win('blk',k);s.hist.push(k);if(s.hist.length>40)s.hist.shift();
 P.path(['usr','ing','svc','pods'],k);if(c.carga>0)P.send('pods','db',c.dbLento?'mid':'ok');
 if(bt.length&&!c.readiness)P.send('svc','pods','fail');
 P.set('prontos',rd.length)}
const limpo=(P,n)=>{const h=P.s.hist.slice(-n);return h.length>=n&&!h.includes('fail')};

const palco={
 nodes:[
  {id:'ing',label:'Ingress',x:.1,y:.16},{id:'svc',label:'Service',x:.36,y:.16},{id:'pods',label:'Pods',x:.62,y:.16},{id:'db',label:'Banco',x:.88,y:.16},
  {id:'usr',label:'Clientes',x:.1,y:.5},{id:'hpa',label:'HPA',x:.36,y:.5},{id:'kubelet',label:'Kubelet',x:.62,y:.5},{id:'cfg',label:'Config',x:.88,y:.5},
  {id:'reg',label:'Registry',x:.36,y:.84},{id:'nos',label:'Nós',x:.62,y:.84}],
 edges:[{from:'usr',to:'ing'},{from:'ing',to:'svc'},{from:'svc',to:'pods'},{from:'pods',to:'db'},{from:'cfg',to:'pods',dash:true},{from:'hpa',to:'pods',dash:true,show:c=>c.hpa},
  {from:'kubelet',to:'pods'},{from:'nos',to:'kubelet'},{from:'reg',to:'nos'}],
 defaults:{carga:400,minRep:2,hpa:true,cpuReq:500,memLim:768,jvmCiente:true,startup:true,readiness:true,livenessDep:false,dbLento:false,multistage:true},
 controls:[
  {type:'range',key:'carga',label:'Carga (req/s)',min:0,max:1200,step:100},
  {type:'range',key:'minRep',label:'Réplicas mínimas',min:1,max:8},
  {type:'range',key:'cpuReq',label:'CPU request por pod',min:250,max:2000,step:250,fmt:v=>v+'m'},
  {type:'range',key:'memLim',label:'Memory limit por pod',min:256,max:1536,step:128,fmt:v=>v+'Mi'},
  {type:'toggle',key:'hpa',label:'HPA (CPU 70%)'},
  {type:'toggle',key:'startup',label:'startupProbe'},
  {type:'toggle',key:'readiness',label:'readinessProbe'},
  {type:'toggle',key:'livenessDep',label:'livenessProbe',onTxt:'checa o banco',offTxt:'só o processo'},
  {type:'toggle',key:'jvmCiente',label:'Heap da JVM',onTxt:'70% do limit',offTxt:'-Xmx1g fixo'},
  {type:'toggle',key:'multistage',label:'Imagem',onTxt:'multi-stage JRE (~200 MB)',offTxt:'JDK + Maven (~700 MB)'},
  {type:'toggle',key:'dbLento',label:'Banco lento'}],
 presets:[
  {label:'Cluster saudável',cfg:{}},
  {label:'Sem startupProbe',cfg:{startup:false}},
  {label:'Sem readiness',cfg:{readiness:false}},
  {label:'OOMKilled',cfg:{jvmCiente:false}},
  {label:'Liveness derruba tudo',cfg:{livenessDep:true,dbLento:true}},
  {label:'Pico sem HPA',cfg:{hpa:false,carga:900}},
  {label:'Request gigante',cfg:{cpuReq:2000,carga:1200,minRep:4}}],
 counters:[
  {key:'erros',label:'Req. com erro',tone:'fail'},
  {key:'prontos',label:'Pods prontos / desejados',get:P=>{const p=P.s.pods.filter(x=>x.st==='pend').length;return (P.c.prontos||0)+' / '+P.s.R+(p?' · '+p+' pending':'')},dep:['erros']},
  {key:'rst',label:'Restarts (OOM · probe)',get:P=>(P.c.rOOM||0)+' · '+(P.c.rLive||0),dep:['rOOM','rLive'],tone:'fail'},
  {key:'cpuC',label:'CPU / request',get:P=>Math.round(Math.min(2,P.s.util||0)*100)+'%',dep:['prontos']},
  {key:'roC',label:'Rollout v1→v2',get:P=>P.s.rolloutOk?'concluído':P.s.b<3?'aguardando':'em curso ('+P.s.pods.filter(p=>p.v<P.s.ver).length+' v1)',dep:['prontos']}],
 windows:[{key:'blk',label:'Blocos de 15 s',size:14}],
 legend:[['ok','atendido'],['mid','atendido, mas lento (banco)'],['fail','erro: sem pod pronto, pod em boot ou saturado'],['mute','sem tráfego']],
 configNome:'deployment.yaml + hpa.yaml (simulação)',
 init(P){const c=P.cfg;const s={b:0,nid:0,ver:1,pods:[],R:c.minRep,down:0,util:0,rolling:false,rolloutOk:null,hist:[]};
  for(let i=0;i<c.minRep;i++)s.pods.push({id:s.nid++,v:1,st:'ready',t:0,bootEl:BOOT,readyFor:0,k:0});return s},
 tick(P){P.every('blk',.5,()=>bloco(P))},
 paint(P){const c=P.cfg,s=P.s;const n=st=>s.pods.filter(p=>p.st===st).length;const rd=n('ready');
  P.node('usr',{st:'idle',sub:c.carga+' req/s'});
  P.node('ing',{st:'on',sub:'TLS + host'});
  P.node('svc',{st:rd?'on':'alert',sub:(c.readiness?rd:rd+n('boot'))+' endpoints'});
  P.node('pods',{st:n('crash')?'alert':n('boot')||n('pull')?'mid':rd?'on':'alert',sub:rd+' ok'+((n('boot')+n('pull'))?' · '+(n('boot')+n('pull'))+' sobe':'')+(n('crash')?' · '+n('crash')+' crash':'')});
  P.node('db',{st:c.dbLento?'mid':'on',sub:c.dbLento?'lento (2 s)':'ok'});
  P.node('hpa',{st:c.hpa?'on':'off',sub:c.hpa?'alvo '+s.R+' (min '+c.minRep+')':'desligado'});
  P.node('kubelet',{st:(P.c.rOOM||P.c.rLive)?'alert':'on',sub:(c.startup?'startup · ':'')+(c.readiness?'ready · ':'')+(c.livenessDep?'live(BD)':'live')});
  P.node('cfg',{st:'on',sub:'CM + Secret'});
  P.node('reg',{st:c.multistage?'on':'mid',sub:c.multistage?'~200 MB':'~700 MB'});
  const pend=n('pend');P.node('nos',{st:pend?'alert':'on',sub:Math.round(s.pods.filter(p=>p.st!=='pend').length*c.cpuReq/10)/100+'/8 vCPU req'+(pend?' · pending':'')})},
 configText(c){return [
  '# deployment.yaml (trecho) — simulação didática',
  'spec:',
  '  replicas: '+c.minRep+'   # o HPA ajusta quando ligado',
  '  strategy: {rollingUpdate: {maxSurge: 1, maxUnavailable: 0}}',
  '  containers:',
  '  - name: pix-api',
  '    image: registry/pix-api@sha256:…   # '+(c.multistage?'multi-stage, base JRE':'imagem de build (JDK + Maven)'),
  '    env:',
  '    - {name: JAVA_TOOL_OPTIONS, value: "'+(c.jvmCiente?'-XX:MaxRAMPercentage=70':'-Xmx1g')+'"}   # heap ≈ '+heap(c)+'Mi, uso total ≈ '+usoMem(c)+'Mi',
  '    envFrom: [{configMapRef: {name: pix-config}}, {secretRef: {name: pix-db}}]',
  '    resources:',
  '      requests: {cpu: '+c.cpuReq+'m, memory: '+c.memLim+'Mi}',
  '      limits:   {memory: '+c.memLim+'Mi}'+(usoMem(c)>c.memLim?'   # uso > limit → OOMKilled':''),
  ...(c.startup?['    startupProbe:   {httpGet: {path: /actuator/health/liveness, port: 8080}, periodSeconds: 5, failureThreshold: 24}']:['    # sem startupProbe']),
  '    livenessProbe:  {httpGet: {path: '+(c.livenessDep?'/actuator/health':'/actuator/health/liveness')+'}, periodSeconds: 10, failureThreshold: 3}'+(c.startup?'':'  # initialDelaySeconds: 10'),
  ...(c.readiness?['    readinessProbe: {httpGet: {path: /actuator/health/readiness}, periodSeconds: 5}']:['    # sem readinessProbe → Service manda tráfego para pod em boot']),
  '---',
  '# hpa.yaml',
  c.hpa?'metrics: [{type: Resource, resource: {name: cpu, target: {type: Utilization, averageUtilization: 70}}}]\nminReplicas: '+c.minRep+'\nmaxReplicas: '+MAXR:'# HPA desligado',
  '# cluster: 2 nós × 4 vCPU alocáveis = 8000m de requests'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const n=st=>s.pods.filter(p=>p.st===st).length;
  t.push(`Bloco ${s.b} (${s.b*SEG}s). ${n('ready')} pod(s) prontos de ${s.R} desejados; cada um atende ~${cap(c)} req/s no request de ${c.cpuReq}m.`);
  if(n('pend'))t.push(`<b>${n('pend')}</b> pod(s) Pending: a soma dos requests passou de 8 vCPU alocáveis.`);
  if(P.c.rOOM)t.push(`<b>${P.c.rOOM}</b> OOMKilled: uso de memória ~${usoMem(c)}Mi para limit de ${c.memLim}Mi.`);
  if(P.c.rLive)t.push(`<b>${P.c.rLive}</b> restart(s) pela liveness${c.livenessDep&&c.dbLento?': ela checa o banco, e reiniciar o pod não conserta o banco':''}${!c.startup?': sem startupProbe, a liveness mata o Spring antes de ele subir':''}.`);
  if(n('crash'))t.push(`${n('crash')} pod(s) em CrashLoopBackOff (espera cresce: 15 s, 30 s, 60 s…).`);
  if(!c.readiness&&n('boot'))t.push('Sem readiness, o Service manda tráfego para pods ainda subindo.');
  if(s.util>1)t.push('Pods saturados: demanda acima do que o request de CPU sustenta.');
  if(s.rolloutOk)t.push(`Rollout v1→v2 concluído no bloco ${s.rolloutOk}.`);else if(s.b>=3)t.push('Rollout em curso: maxUnavailable 0 mantém os pods velhos até um novo ficar pronto.');
  if(P.c.erros)t.push(`Total: <b>${P.c.erros}</b> requisições com erro.`);
  return t.join(' ')}
};

const dossie=(itens,matriz,adr)=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'acordeao',intro:'Domínio fictício: pix-api num cluster Kubernetes de 2 nós. Números são premissas com conta visível, não benchmark.',itens},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:matriz[0],rows:matriz.slice(1)},
 {tipo:'html',titulo:'Decision Record (ADR curto)',html:adr}]});

window.TEMA={
id:'cloud-native-k8s',titulo:'Cloud native, Docker e Kubernetes',curto:'Kubernetes',alvo:4,
premissa:'Nível assumido: intermediário (já usou Docker e um cluster, Java/Spring Boot com Actuator). Domínio: pix-api fictícia. Simulação em blocos de 15 s: boot do Spring de 45 s, 2 ms de CPU por requisição e tempos de pull são hipotéticos; o HPA usa a demanda de CPU (simplificação). Estado do Kubernetes conferido em dez/2026 (v1.35 tornou estável o redimensionamento in-place de pods; v1.36 saiu em abr/2026).',
palco,
inicio:{titulo:'O orquestrador só ajuda se você contar a verdade a ele',
 lead:'Kubernetes decide onde rodar, quando reiniciar, para quem mandar tráfego e quantas réplicas manter — com base no que você declara: requests e limits, probes, imagem e configuração. Probe errada reinicia pod saudável; request errado impede o agendamento; JVM que ignora o limit vira OOMKilled. Cloud native é declarar isso com precisão e saber quando a plataforma não é a resposta.',
 pontos:[['Por que existe','Rodar dezenas de serviços em várias máquinas com deploy, escala e recuperação automáticos, de forma declarativa e reproduzível.'],
  ['Que problema resolve','Reinício de processo morto, distribuição de tráfego só para quem está pronto, escala por carga, rollout sem downtime e configuração separada da imagem.'],
  ['Onde se usa','Plataformas com muitos serviços e times; OpenShift, EKS, AKS e GKE são distribuições/serviços gerenciados.'],
  ['O que você vai treinar','Imagem multi-stage, startup/readiness/liveness, requests/limits e OOMKilled, HPA e scheduling, Service/Ingress, ConfigMap/Secret e noções de service mesh.']]},
labIntro:'Cada bloco são 15 s. No bloco 3 começa um rollout v1→v2 (maxSurge 1, maxUnavailable 0). Mude probes, recursos, imagem e HPA; use os presets para quebrar o cluster.',

context:[
 {titulo:'O Spring demora a subir',cfg:{startup:false},texto:'Sem startupProbe, a liveness começa a checar 10 s depois do start. O Spring leva ~45 s; a liveness falha 3 vezes e o kubelet mata o container. Ele reinicia, morre de novo: CrashLoopBackOff. Os pods velhos seguram o tráfego porque maxUnavailable é 0.',olhe:'restarts por probe e o rollout parado.',foco:['kubelet','pods']},
 {titulo:'Tráfego para quem não está pronto',cfg:{readiness:false},texto:'Sem readinessProbe, o pod entra nos endpoints do Service assim que o container inicia. Durante o boot, a fatia de tráfego dele vira erro de conexão.',olhe:'tokens vermelhos do Service para os pods no rollout.',foco:['svc','pods']},
 {titulo:'JVM que ignora o container',cfg:{jvmCiente:false},texto:'-Xmx1g fixo num container com limit de 768Mi: heap + metaspace + threads passam do limit e o kernel mata o processo (OOMKilled, exit 137). Com MaxRAMPercentage, a JVM calcula a heap a partir do limit.',olhe:'restarts por OOM e pods em CrashLoopBackOff.',foco:['pods','kubelet']},
 {titulo:'Liveness que olha o banco',cfg:{livenessDep:true,dbLento:true},texto:'A liveness chama /actuator/health, que inclui o banco. O banco fica lento; todos os pods falham a liveness e são reiniciados juntos. Reiniciar não conserta o banco e derruba o serviço inteiro.',olhe:'todos os pods reiniciando e erros em todos os blocos.',foco:['kubelet','db']},
 {titulo:'Pico de carga',cfg:{carga:900,multistage:false},texto:'A carga sobe para 900 req/s. O HPA pede mais réplicas, mas cada pod novo precisa baixar uma imagem de 700 MB e subir o Spring. Com imagem multi-stage, o pull cai e a capacidade chega antes.',olhe:'pods “subindo” e o tempo até os erros pararem.',foco:['hpa','reg','nos']},
 {titulo:'Request grande demais',cfg:{cpuReq:2000,carga:1200,minRep:4},texto:'Request de 2 vCPU por pod e 4 réplicas: os 8 vCPU alocáveis estão reservados. No rollout, o pod extra (maxSurge 1) não cabe e fica Pending; o rollout não anda. Request é reserva, não uso: deve refletir o consumo real e deixar folga para surge.',olhe:'o pod Pending e o rollout parado.',foco:['nos','pods']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Imagem multi-stage','<p>Um estágio com JDK + Maven compila; o estágio final copia só o jar (ou as camadas do Spring Boot) para uma base JRE mínima, com usuário não root. Imagem menor = pull mais rápido, menos CVEs e menor superfície.</p><pre>FROM maven:3-eclipse-temurin-21 AS build\nWORKDIR /src\nCOPY . .\nRUN mvn -B -DskipTests package\n\nFROM eclipse-temurin:21-jre\nRUN useradd -r app\nUSER app\nCOPY --from=build /src/target/pix-api.jar /app/app.jar\nENTRYPOINT ["java","-jar","/app/app.jar"]</pre>'],
  ['Probes','<p><b>startupProbe</b>: protege o boot lento; enquanto não passa, liveness e readiness não rodam. <b>readinessProbe</b>: decide se o pod recebe tráfego (sai dos endpoints sem reiniciar). <b>livenessProbe</b>: decide se o container deve ser reiniciado — deve detectar só travamento do próprio processo, nunca dependência externa.</p><p class="muted">Spring Boot Actuator expõe /actuator/health/liveness e /readiness (probes habilitadas automaticamente em Kubernetes).</p>'],
  ['Requests × limits','<p><b>Request</b> é reserva usada pelo scheduler e base do HPA. <b>Limit</b> é teto: CPU acima do limit é estrangulada (throttling); memória acima do limit mata o processo (OOMKilled). Muitas equipes não definem limit de CPU para evitar throttling e definem limit de memória igual ao request.</p>'],
  ['HPA','<p>Ajusta réplicas por métrica: desejado = ceil(atual × utilização / alvo). Utilização de CPU é relativa ao <b>request</b>. Reage em dezenas de segundos, mas pod novo ainda precisa agendar, baixar imagem e subir. Escala para baixo com janela de estabilização (padrão 5 min).</p>'],
  ['Service, Ingress e descoberta','<p><b>Service</b> dá um nome DNS estável e balanceia entre os endpoints prontos. <b>Ingress</b> (ou Gateway API) expõe HTTP externo com host, caminho e TLS. Descoberta é por DNS do cluster: <code>pix-api.pagamentos.svc.cluster.local</code>.</p>'],
  ['ConfigMap e Secret','<p>Configuração fora da imagem: o mesmo artefato roda em todos os ambientes. Secret é só base64 por padrão: habilite criptografia em repouso no etcd, restrinja RBAC ou use cofre externo (ex.: External Secrets, Vault). Variável de ambiente não muda sem reiniciar o pod; volume montado é atualizado.</p>'],
  ['Service mesh (noções)','<p>Proxy por pod (sidecar) ou por nó (modo ambient do Istio) aplica mTLS, retries, timeouts, divisão de tráfego e telemetria sem mudar o código. Custo: mais latência, memória e operação. Vale com muitos serviços e exigência de mTLS/canary fino; evite para poucos serviços.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Kubernetes (gerenciado ou OpenShift)','Muitos serviços e times, deploy frequente, escala por carga, plataforma compartilhada','Poucos serviços, time pequeno sem plataforma, carga estável','Automação e padronização; curva de aprendizado e custo de operar o cluster'],
   ['PaaS/serverless de containers (ex.: Cloud Run, App Runner, Azure Container Apps)','Serviços HTTP sem estado, time pequeno, tráfego variável','Workloads com estado, rede customizada, necessidade de controle fino','Pouca operação; menos controle e dependência do provedor'],
   ['VM com processo gerenciado (systemd)','Um ou dois serviços estáveis, requisitos simples','Escala frequente, muitos deploys diários','Simples e previsível; deploy, escala e recuperação manuais'],
   ['Service mesh','Dezenas de serviços, mTLS obrigatório, canary por peso, telemetria uniforme','Poucos serviços; time sem capacidade de operar o mesh','Políticas sem código; latência, memória e complexidade extra']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Probe mal desenhada','<p>Liveness sem startup mata boot lento (CrashLoopBackOff). Liveness que checa dependência reinicia todos os pods quando o banco oscila. Detecção: restarts e eventos do pod (<code>kubectl describe pod</code>). Correção: startupProbe para boot, liveness só do processo, readiness para dependências críticas (com cuidado para não tirar todos de uma vez).</p>'],
   ['OOMKilled e throttling','<p>Memória acima do limit → exit 137, OOMKilled. CPU no limit → latência por throttling sem erro aparente. Detecção: <code>kube_pod_container_status_last_terminated_reason</code>, métricas de throttling do cAdvisor. Correção: JVM ciente do container (MaxRAMPercentage), limits baseados em medição.</p>'],
   ['Requests irreais','<p>Request alto → Pending e cluster ocioso pago; request baixo → nó superlotado e HPA disparando cedo. Revise com dados (VPA em modo recomendação).</p>'],
   ['Custo operacional','<p>Upgrades do cluster a cada versão suportada, políticas de rede e RBAC, imagens corrigidas de CVE, observabilidade por pod, capacity do cluster (cluster autoscaler/Karpenter).</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'pix-api: Spring Boot leva 45 s para subir, depende do banco, picos de 3× no meio-dia.',itens:[
   ['livenessProbe em /actuator/health (inclui banco)','Inadequada','Banco lento reinicia todos os pods; reinício não conserta o banco.'],
   ['startupProbe com até 120 s + liveness só do processo','Adequada','Protege o boot e só reinicia processo travado.'],
   ['Request de CPU = pico absoluto de um pod','Inadequada','Reserva demais, gera Pending e desperdício; use consumo típico e deixe o HPA escalar.'],
   ['HPA por CPU com minReplicas 2 e imagem enxuta','Adequada','Escala com o pico e o pod novo chega rápido.']]}]},
 dossie([
  ['Problem Statement','<p>Rodar a pix-api com zero downtime em deploy, aguentar pico de 3× e se recuperar de falhas de processo sem intervenção.</p>'],
  ['Requirements','<p><b>Funcionais:</b> HTTPS externo, rollout sem downtime, configuração por ambiente. <b>Não funcionais:</b> zero erro em rollout, escala de 400 para 900 req/s em ≤ 90 s, restart automático de processo travado, segredos fora da imagem.</p>'],
  ['Constraints','<p>2 nós de 4 vCPU alocáveis; boot do Spring ~45 s; banco gerenciado fora do cluster.</p>'],
  ['Capacity Estimation','<p>Premissa: 2 ms de CPU por requisição → 500m atendem 250 req/s. Pico 900 req/s ÷ (250 × 0,7) = 5,1 → <b>6 pods</b> × 500m = 3 vCPU de request (cabe em 8). Com request de 2000m, 900 ÷ (1000 × 0,7) = 2 pods, mas só cabem 4 pods no total, e cada um reserva 2 vCPU. Tempo para pod novo: pull (15 s multi-stage, 75 s imagem gorda) + boot 45 s.</p>'],
  ['Architecture','<p>Ingress (TLS) → Service → Deployment (HPA) → banco externo. ConfigMap e Secret por ambiente. Probes do Actuator.</p>'],
  ['Communication','<p>Síncrono via Service/DNS; dentro do cluster opcionalmente com mTLS do mesh. Eventos assíncronos via broker fora deste lab.</p>'],
  ['Data Strategy','<p>Pods sem estado; estado no banco. Sessões e cache fora do pod (para que qualquer réplica atenda).</p>'],
  ['Failure Analysis','<p>Processo travado → liveness reinicia. Pod sem dependência → readiness tira do Service. Nó perdido → reagendamento (PodDisruptionBudget e réplicas em nós diferentes com topologySpreadConstraints).</p>'],
  ['Scalability','<p>HPA para pods; cluster autoscaler para nós; o banco limita: réplicas × pool de conexões (lab Performance).</p>'],
  ['Security','<p>Imagem mínima não root, assinada; Secret com criptografia em repouso e RBAC; NetworkPolicy restringindo quem fala com o banco; securityContext readOnlyRootFilesystem.</p>']],
  [['Opção','Tempo até capacidade','Custo','Risco'],['Imagem gorda + sem startup','Nunca (CrashLoop)','—','Alto'],['Multi-stage + probes certas + HPA','~60 s','Baixo','Baixo'],['minReplicas alto (pré-escala)','Imediato','Alto (ocioso)','Baixo'],['Request alto','Limitado a 4 pods','Alto','Pending']],
  '<p><b>Contexto:</b> CrashLoop em rollout e OOMKilled no pico. <b>Decisão:</b> imagem multi-stage JRE, startupProbe 120 s, liveness só do processo, readiness com dependências, MaxRAMPercentage=70, request de CPU por medição, HPA 70% com minReplicas 2. <b>Consequências:</b> revisar requests trimestralmente. <b>Rejeitada:</b> liveness com banco.</p>'),
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Liveness × readiness','Liveness reinicia o container; readiness só tira o pod do tráfego.'],
  ['Request × limit','Request reserva e agenda; limit é teto (CPU estrangula, memória mata).'],
  ['Pending × CrashLoopBackOff','Pending: não há onde agendar. CrashLoop: agendou, mas o container morre ao rodar.'],
  ['Service × Ingress','Service balanceia dentro do cluster; Ingress/Gateway expõe HTTP para fora.'],
  ['Secret × criptografia','Secret é base64 por padrão; criptografia em repouso e RBAC são configurações à parte.']]}],

passosCfg:{},
passos:[
 {titulo:'Vida de um pod no rollout',intro:'Do kubectl apply ao tráfego.',passos:[
  {t:'Agendamento',d:'O scheduler procura um nó com CPU e memória livres para os requests. Se não houver, o pod fica Pending.',foco:['nos'],code:'kubectl get pods -o wide\nkubectl describe pod pix-api-7c9… | grep -A3 Events\n# 0/2 nodes are available: 2 Insufficient cpu.'},
  {t:'Pull da imagem',d:'O kubelet baixa as camadas que o nó ainda não tem. Imagem multi-stage reduz tempo e superfície de ataque.',foco:['reg','nos'],caminho:['reg','nos']},
  {t:'startupProbe',d:'Enquanto o Spring sobe, só a startupProbe roda. Passou, começam liveness e readiness.',foco:['kubelet'],caminho:['nos','kubelet','pods'],tipo:'mid',code:'startupProbe:\n  httpGet: {path: /actuator/health/liveness, port: 8080}\n  periodSeconds: 5\n  failureThreshold: 24   # até 120 s para subir'},
  {t:'readinessProbe → endpoints',d:'Pronto, o pod entra nos endpoints do Service e recebe tráfego. Só então o rollout derruba um pod velho.',foco:['svc','pods'],caminho:['svc','pods'],code:'readinessProbe:\n  httpGet: {path: /actuator/health/readiness, port: 8080}\n  periodSeconds: 5\n# application.yml\nmanagement.endpoint.health.group.readiness.include: readinessState,db'},
  {t:'livenessProbe em regime',d:'Só checa se o processo responde. Travou (deadlock, loop)? Reinicia.',foco:['kubelet'],code:'livenessProbe:\n  httpGet: {path: /actuator/health/liveness, port: 8080}\n  periodSeconds: 10\n  failureThreshold: 3'},
  {t:'Encerramento gracioso',d:'Pod velho recebe SIGTERM, sai dos endpoints, termina requisições em andamento (server.shutdown=graceful) dentro do terminationGracePeriodSeconds.',foco:['pods']}]},
 {titulo:'Recursos e escala',passos:[
  {t:'Medir o consumo',d:'Teste de carga: 2 ms de CPU por requisição e ~700Mi de memória no pico (hipotético).',foco:['pods']},
  {t:'Definir requests e limits',d:'CPU request pelo consumo típico; memória request = limit, com folga sobre o uso medido.',foco:['pods','nos'],code:'resources:\n  requests: {cpu: 500m, memory: 768Mi}\n  limits:   {memory: 768Mi}\nenv:\n- {name: JAVA_TOOL_OPTIONS, value: "-XX:MaxRAMPercentage=70"}'},
  {t:'HPA',d:'Alvo de 70% do request; mínimo 2 réplicas para tolerar perda de um pod.',foco:['hpa'],caminho:['hpa','pods'],code:'apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nspec:\n  scaleTargetRef: {apiVersion: apps/v1, kind: Deployment, name: pix-api}\n  minReplicas: 2\n  maxReplicas: 8\n  metrics:\n  - type: Resource\n    resource: {name: cpu, target: {type: Utilization, averageUtilization: 70}}'},
  {t:'Configuração e segredos',d:'ConfigMap para parâmetros, Secret para credenciais; a imagem é a mesma em todos os ambientes.',foco:['cfg'],caminho:['cfg','pods']}]}],

cenarios:[
 Q('Rollout sem startupProbe; o Spring leva 45 s. O que acontece com os pods novos?',['Sobem normalmente','Entram em CrashLoopBackOff e o rollout trava','Ficam Pending'],1,
  'Liveness começa cedo e mata o container antes de ele terminar o boot, repetidamente.',
  {titulo:'Boot lento',situacao:'Rollout v1→v2 sem startupProbe.',skill:'probes',setup:{startup:false},rotulo:'sem startup',ate:P=>(P.c.rLive||0)>=2,tempo:10,
   resultado:P=>`${P.c.rLive||0} restarts por liveness; rollout ${P.s.rolloutOk?'concluído':'travado'}; erros ${P.c.erros||0}.`,erros:['Aumentar initialDelaySeconds para 5 min (atrasa detecção de travamento para sempre).','Remover a liveness.']}),
 Q('Rollout sem readinessProbe. Erros?',['Nenhum','Sim, durante o boot de cada pod novo','Só se o pod morrer'],1,
  'O pod entra nos endpoints antes de o Spring responder: a fatia dele falha.',
  {titulo:'Sem readiness',situacao:'Rollout v1→v2 sem readiness.',skill:'readiness',setup:{readiness:false},rotulo:'sem readiness',ate:P=>!!P.s.rolloutOk,tempo:12,
   resultado:P=>`${P.c.erros||0} requisições com erro no rollout.`,erros:['Achar que maxUnavailable 0 basta.','Usar a mesma rota para readiness e liveness.']}),
 Q('-Xmx1g fixo e limit de 768Mi. O que o kubelet registra?',['Throttling','OOMKilled e restart','Nada'],1,
  'Heap + memória fora da heap passam do limit; o kernel mata o processo.',
  {titulo:'OOMKilled',situacao:'JVM com heap fixa maior que o limit.',skill:'recursos',setup:{jvmCiente:false},rotulo:'-Xmx1g',ate:P=>(P.c.rOOM||0)>=2,tempo:8,
   resultado:P=>`${P.c.rOOM||0} OOMKilled; erros ${P.c.erros||0}.`,erros:['Tirar o limit de memória.','Calcular só a heap e esquecer metaspace, threads e buffers.']}),
 Q('Liveness checa o banco e o banco fica lento. O que acontece?',['Só os pods afetados reiniciam','Todos reiniciam juntos e o serviço cai','O HPA escala'],1,
  'Todos dependem do mesmo banco: falham juntos e o reinício em massa derruba o serviço.',
  {titulo:'Liveness com dependência',situacao:'Banco lento; liveness em /actuator/health completo.',skill:'probes',setup:{livenessDep:true,dbLento:true},rotulo:'liveness com banco',ate:P=>(P.c.erros||0)>0&&(P.c.rLive||0)>=3,tempo:8,
   resultado:P=>`${P.c.rLive||0} restarts; ${P.c.erros||0} erros. Sem a dependência na liveness, o serviço ficaria lento, mas de pé.`,erros:['“Health check completo” como liveness.','Achar que reiniciar resolve problema externo.']}),
 Q('Pico de 900 req/s, HPA ligado, imagem de 700 MB. Quanto dura o período com erros, comparado à imagem enxuta?',['Igual','Mais longo: cada pod novo espera o pull','Mais curto'],1,
  'HPA decide rápido; a capacidade só chega quando o pod baixa a imagem e sobe.',
  {titulo:'Pico com imagem gorda',situacao:'900 req/s, imagem JDK + Maven.',skill:'imagem',antes:{carga:900},setup:{carga:900,multistage:false},rotulo:'imagem 700 MB',ate:P=>P.s.b>=12,tempo:8,
   resultado:P=>`${P.s.hist.filter(x=>x==='fail').length} bloco(s) de 15 s com erro; ${P.c.erros||0} erros.`,erros:['Achar que HPA é instantâneo.','Usar a imagem de build em produção.']}),
 Q('Sem HPA, 2 réplicas, 900 req/s. O que o palco mostra?',['Kubernetes escala sozinho','Pods saturados e erros constantes','Pending'],1,
  'Kubernetes não escala nada que você não declarou: sem HPA, réplicas são fixas.',
  {titulo:'Pico sem HPA',situacao:'2 réplicas fixas.',skill:'hpa',setup:{hpa:false,carga:900},rotulo:'sem HPA',ate:P=>P.s.b>=6,tempo:5,
   resultado:P=>`CPU/request ${Math.round(Math.min(2,P.s.util)*100)}%; ${P.c.erros||0} erros.`,erros:['Confundir self-healing com autoscaling.','Esperar que o cluster autoscaler crie pods.']}),
 Q('4 réplicas com request de 2 vCPU em 8 vCPU alocáveis. O que acontece no rollout?',['Conclui normalmente','O pod extra do surge fica Pending e o rollout trava','Os pods velhos morrem antes'],1,
  'O scheduler soma requests, não uso real: não há espaço para o pod de surge.',
  {titulo:'Request gigante',situacao:'cpuReq 2000m × 4 réplicas, 8 vCPU alocáveis.',skill:'hpa',setup:{cpuReq:2000,carga:1200,minRep:4},rotulo:'request 2 vCPU',ate:P=>P.s.b>=8,tempo:6,
   resultado:P=>`${P.s.pods.filter(p=>p.st==='pend').length} pod(s) Pending; rollout ${P.s.rolloutOk?'concluído':'travado'}.`,erros:['Definir request pelo pico absoluto.','Esquecer que maxSurge precisa de espaço livre no cluster.']})],

skills:[
 {id:'imagem',nome:'Imagem multi-stage e tempo de subida',curto:'Imagem',
  main:Q('Pico com imagem de 700 MB. O que atrasa a capacidade?',['O HPA','O pull da imagem em cada pod novo','O Service'],1,'Pod novo precisa baixar a imagem antes de subir.',{setup:{carga:900,multistage:false},rotulo:'imagem gorda',ate:P=>P.s.b>=8,tempo:6,resultado:P=>`${P.c.erros||0} erros até agora.`}),
  nar:Q('O que vai para o estágio final de uma imagem multi-stage Java?',['JDK, Maven e fontes','Só o JRE e o jar/camadas','Nada'],1,'O resto fica no estágio de build.'),
  devil:Q('Com cache de camadas no nó, o tamanho não importa.',['Certo','Errado: nós novos (autoscaler) e mudança de base invalidam o cache; e cada pacote extra é CVE a corrigir','Certo para Java'],1,'Tamanho afeta escala e segurança.'),
  explica:'Multi-stage separa build de runtime: base JRE mínima, usuário não root, camadas do Spring Boot para cache eficiente, digest imutável. Menos MB = pull rápido em nó novo e menor superfície.',
  reteste:Q('Por que rodar como usuário não root?',['Desempenho','Limitar dano se o processo for comprometido','Exigência do Java'],1,'Princípio do menor privilégio.'),
  tarefa:{texto:'Pico de <b>900 req/s</b> com HPA: limite a <b>no máximo 5 blocos com erro</b> e deixe os <b>últimos 6 blocos limpos</b>, sem subir réplicas mínimas.',setup:{carga:900,multistage:false},restricao:c=>c.minRep<=2&&c.carga>=900&&c.hpa,
   check:P=>P.s.b>=12&&P.s.hist.filter(x=>x==='fail').length<=5&&limpo(P,6),dica:'O HPA decide rápido; o que demora para o pod novo existir? Reinicie o palco.',ok:'Imagem enxuta: capacidade chega em ~1 minuto.'}},
 {id:'probes',nome:'startupProbe e livenessProbe',curto:'Liveness',
  main:Q('Sem startupProbe e boot de 45 s, o rollout…',['Conclui','Trava em CrashLoopBackOff','Fica Pending'],1,'A liveness mata o boot.',{setup:{startup:false},rotulo:'sem startup',ate:P=>(P.c.rLive||0)>=2,tempo:10,resultado:P=>`${P.c.rLive||0} restarts.`}),
  nar:Q('A liveness deve verificar…',['O banco e as APIs externas','Só se o próprio processo responde','Nada'],1,'Reinício só conserta o próprio processo.'),
  devil:Q('Sem liveness, um pod travado em deadlock ficaria para sempre. Então liveness deve ser bem rigorosa.',['Sim','Rigorosa no que importa (processo), tolerante a pausas (failureThreshold) e protegida no boot (startup)','Sim, período de 1 s'],1,'Liveness agressiva demais causa mais quedas do que evita.'),
  explica:'startupProbe cobre o boot (period × failureThreshold ≥ tempo de subida). livenessProbe detecta travamento do processo, com tolerância. Nunca inclua dependências externas na liveness.',
  reteste:Q('Pod reinicia a cada 40 s durante o boot; eventos mostram “Liveness probe failed”. Correção?',['Mais CPU','startupProbe com tempo suficiente','Remover readiness'],1,'Proteja o boot.'),
  tarefa:{texto:'Conclua o <b>rollout v1→v2</b> sem <b>nenhum restart</b>.',setup:{startup:false},restricao:c=>!c.livenessDep||!c.dbLento,
   check:P=>!!P.s.rolloutOk&&!(P.c.rLive)&&!(P.c.rOOM),dica:'O Spring precisa de ~45 s; quem está checando cedo demais? Reinicie o palco.',ok:'Boot protegido; a liveness só vale depois de subir.'}},
 {id:'readiness',nome:'readinessProbe e Service',curto:'Readiness',
  main:Q('Sem readiness, o Service manda tráfego para…',['Só pods prontos','Todo pod com container iniciado','Nenhum'],1,'Endpoints incluem quem ainda está subindo.',{setup:{readiness:false},rotulo:'sem readiness',ate:P=>(P.c.erros||0)>0,tempo:8,resultado:P=>`${P.c.erros||0} erros.`}),
  nar:Q('Readiness falhando faz o pod…',['Reiniciar','Sair dos endpoints, sem reiniciar','Ser deletado'],1,'Só deixa de receber tráfego.'),
  devil:Q('Readiness deve incluir o banco; se o banco cair, todos saem do Service. Isso é bom?',['Sempre','Depende: evita mandar tráfego a pod sem dependência, mas se todos saem, o cliente recebe 503 do Ingress em vez de uma resposta degradada','Nunca'],1,'Decida pelo comportamento desejado com a dependência fora.'),
  explica:'readinessProbe controla os endpoints do Service. Combine com maxUnavailable 0, graceful shutdown e preStop para que rollout e scale-in não percam requisições.',
  reteste:Q('Durante o scale-in, requisições em andamento falham. O que falta?',['Mais réplicas','Graceful shutdown (SIGTERM, terminar em andamento) e preStop','Liveness'],1,'Saída também precisa ser graciosa.'),
  tarefa:{texto:'Conclua o <b>rollout v1→v2</b> com <b>zero requisições com erro</b>.',setup:{readiness:false},
   check:P=>!!P.s.rolloutOk&&!(P.c.erros),dica:'Quem decide se o pod novo já pode receber tráfego? Reinicie o palco.',ok:'Pod só entra no Service quando responde.'}},
 {id:'recursos',nome:'Requests, limits e OOMKilled',curto:'Recursos',
  main:Q('-Xmx1g fixo com limit de 768Mi. Resultado?',['Throttling','OOMKilled em loop','Pending'],1,'Memória acima do limit mata o processo.',{setup:{jvmCiente:false},rotulo:'heap fixa',ate:P=>(P.c.rOOM||0)>=1,tempo:6,resultado:P=>`${P.c.rOOM||0} OOMKilled.`}),
  nar:Q('CPU acima do limit causa…',['OOMKilled','Throttling (processo estrangulado)','Pending'],1,'CPU é compressível; memória não.'),
  devil:Q('Então é só remover o limit de memória.',['Sim','Não: um vazamento derruba o nó e outros pods; ajuste a JVM ao limit','Sim, com HPA'],1,'O limit protege vizinhos.'),
  explica:'Memória: limit = request, com a JVM calculando a heap a partir do limit (MaxRAMPercentage ~70–75%) e folga para metaspace, threads e buffers diretos. CPU: request pelo consumo típico; limit de CPU com cautela por causa do throttling.',
  reteste:Q('Exit code 137 no pod significa geralmente…',['Erro de aplicação','SIGKILL (ex.: OOMKilled)','Sucesso'],1,'128 + 9.'),
  tarefa:{texto:'Rode <b>12 blocos</b> sem <b>nenhum OOMKilled</b> e sem erros, com limit de memória <b>≤ 1024Mi</b>.',setup:{jvmCiente:false},restricao:c=>c.memLim<=1024,
   check:P=>P.s.b>=12&&!(P.c.rOOM)&&!(P.c.erros),dica:'Quem decide o tamanho da heap: você fixo ou a JVM olhando o container? Reinicie o palco.',ok:'Heap derivada do limit, com folga fora da heap.'}},
 {id:'hpa',nome:'HPA e scheduling',curto:'HPA',
  main:Q('2 réplicas fixas e 900 req/s. O Kubernetes…',['Escala sozinho','Mantém 2 réplicas saturadas','Reinicia os pods'],1,'Sem HPA, não há escala.',{setup:{hpa:false,carga:900},rotulo:'sem HPA',ate:P=>P.s.b>=5,tempo:5,resultado:P=>`${P.c.erros||0} erros.`}),
  nar:Q('A utilização de CPU do HPA é relativa a…',['Limit','Request','Núcleos do nó'],1,'Request.'),
  devil:Q('Basta minReplicas alto, sem HPA.',['Sim','Funciona, mas paga capacidade ociosa o dia todo e não cobre pico maior que o previsto','Sim, é a prática recomendada'],1,'Pré-escala é válida para picos conhecidos; HPA cobre o resto.'),
  explica:'HPA: desejado = ceil(atual × utilização/alvo), entre min e max. Request realista evita Pending e escala precoce. Cluster autoscaler adiciona nós quando há Pending. Banco não escala com o HPA.',
  reteste:Q('3 pods a 140% do request, alvo 70%. Desejado?',['3','6','9'],1,'ceil(3 × 1,4/0,7) = 6.'),
  tarefa:{texto:'Aguente <b>900 req/s</b> com <b>no máximo 2 réplicas mínimas</b>: os <b>últimos 6 blocos sem erro</b> e <b>nenhum pod Pending</b>.',setup:{hpa:false,carga:900},restricao:c=>c.minRep<=2&&c.carga>=900,
   check:P=>P.s.b>=12&&limpo(P,6)&&!P.s.pods.some(p=>p.st==='pend'),dica:'Quem aumenta réplicas por carga? Reinicie o palco.',ok:'Escala automática dimensionada pelo request.'}}],

diagnostico:[
 Q('O estágio final de uma imagem Java multi-stage contém…',['JDK + Maven','JRE + jar','Fontes','Não sei'],1,'',{skill:'imagem'}),
 Q('A livenessProbe deve checar o banco?',['Sim','Não','Só em produção','Não sei'],1,'',{skill:'probes'}),
 Q('Qual probe tira o pod do Service sem reiniciá-lo?',['liveness','readiness','startup','Não sei'],1,'',{skill:'readiness'}),
 Q('Memória acima do limit causa…',['Throttling','OOMKilled','Pending','Não sei'],1,'',{skill:'recursos'}),
 Q('Pods Pending com “Insufficient cpu” indicam…',['Uso alto de CPU','Soma de requests maior que o alocável','Bug no HPA','Não sei'],1,'',{skill:'hpa'})],

final:{pergunta:Q('Sem startup, sem readiness, liveness com banco, -Xmx1g, imagem gorda, sem HPA, banco lento e pico de 900 req/s. O que causa a maior parte do dano?',['A imagem gorda','Probes erradas e heap fixa: o kubelet mata pods saudáveis','A falta de HPA','O banco'],1,'Antes de escalar, pare de matar os pods que já existem.',
  {setup:{startup:false,readiness:false,livenessDep:true,dbLento:true,jvmCiente:false,multistage:false,hpa:false,carga:900},rotulo:'cluster em pane',tempo:4}),
 tarefa:{texto:'Com o banco ainda lento e <b>900 req/s</b>: conclua o <b>rollout</b>, <b>zero restarts</b>, <b>últimos 8 blocos sem erro</b>, <b>nenhum Pending</b>, réplicas mínimas <b>≤ 2</b> e limit de memória <b>≤ 1024Mi</b>.',
  setup:{startup:false,readiness:false,livenessDep:true,dbLento:true,jvmCiente:false,multistage:false,hpa:false,carga:900},restricao:c=>c.dbLento&&c.carga>=900&&c.minRep<=2&&c.memLim<=1024,
  check:P=>!!P.s.rolloutOk&&P.s.b>=16&&limpo(P,8)&&!(P.c.rOOM)&&!(P.c.rLive)&&!P.s.pods.some(p=>p.st==='pend'),
  dica:'Cinco peças: probes (três), heap, imagem e escala. Reinicie o palco depois.',ok:'Pods sobem protegidos, só recebem tráfego prontos, não morrem por dependência nem por memória, e a capacidade chega a tempo.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos, domínio fictício)',blocos:[{tipo:'percurso',itens:[
  {nome:'Case 1 — Migrar de VM para Kubernetes',passos:[{fase:'Contexto',d:'pix-api em 2 VMs com deploy por script.'},{fase:'Passos',d:'Dockerfile multi-stage, probes do Actuator, ConfigMap/Secret, Deployment + Service + Ingress, HPA.'},{fase:'Validação',d:'Rollout com tráfego sintético contínuo: zero erros; kill de pod: reposição automática.'}],fim:'Deploy sem downtime e escala por carga.',risco:'Levar estado local (arquivos, sessão) para o pod: perde-se no restart.'},
  {nome:'Case 2 — OOMKilled só em produção',passos:[{fase:'Sintoma',d:'Restarts com exit 137 no pico; homologação ok.'},{fase:'Causa',d:'-Xmx fixo + mais threads no pico (memória fora da heap).'},{fase:'Correção',d:'MaxRAMPercentage=70, limit pelo uso medido no pico, alerta de restarts por OOM.'}],fim:'Zero OOM; heap acompanha o limit.',risco:'Subir limit sem medir: vazamento real fica escondido.'},
  {nome:'Case 3 — Adotar service mesh?',passos:[{fase:'Pedido',d:'Segurança exige mTLS entre 40 serviços; time quer canary por peso.'},{fase:'Análise',d:'Alternativas: mTLS no código (bibliotecas em 3 linguagens) × mesh. Custo do mesh: proxies, upgrades, latência.'},{fase:'Decisão',d:'Mesh em modo ambient para mTLS; canary com Argo Rollouts; piloto em 5 serviços antes de expandir.'}],fim:'Decisão por requisito, com piloto e métricas.',risco:'Mesh adotado por moda num cluster com 4 serviços.'}]}]},
 {tipo:'html',titulo:'Fontes (consultadas em dez/2026)',html:'<ul><li>Kubernetes docs: Pod lifecycle, Configure Liveness, Readiness and Startup Probes, Resource Management for Pods and Containers, Horizontal Pod Autoscaling (kubernetes.io/docs).</li><li><a href="https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga">Kubernetes 1.35: In-Place Pod Resize Graduates to Stable</a> (dez/2025) e <a href="https://kubernetes.io/blog/2026/04/30/kubernetes-v1-36-inplace-pod-level-resources-beta/">Kubernetes v1.36</a> (abr/2026).</li><li>Spring Boot reference: Kubernetes probes (Actuator liveness/readiness), graceful shutdown.</li><li>Docker docs: multi-stage builds.</li><li>Istio docs: sidecar e ambient mode.</li></ul><p class="muted">Tempos de boot e pull, 2 ms de CPU por requisição, 200Mi fora da heap e a regra simplificada do HPA (usa demanda, não uso medido) são hipotéticos. Confira a versão do seu cluster: OpenShift e serviços gerenciados podem estar algumas versões atrás.</p>'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Imagem:</b> multi-stage, base mínima, não root, digest (lab CI/CD).','<b>Pod:</b> startup → readiness → liveness; graceful shutdown.','<b>Recursos:</b> requests (scheduling, HPA) × limits (throttling, OOMKilled); JVM ciente do container (lab JVM por Dentro).','<b>Escala:</b> HPA → cluster autoscaler → limites do banco (lab Performance).','<b>Rede:</b> Service, DNS, Ingress/Gateway API, NetworkPolicy; service mesh quando houver requisito.','<b>Ligações:</b> SRE e SLO (alertas sobre restarts e burn), Resiliência (timeouts com dependências).']}]
};
})();
