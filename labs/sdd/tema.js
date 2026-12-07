/* Tema: Spec-Driven Development com agentes de IA — migrado do "SDD Lab" (v1). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const last=(w,n)=>(w||[]).slice(-n);
const NIV=['spec-first','spec-anchored','spec-as-source'];

/* ---------- simulação do palco ---------- */
function fim(P,k,why){P.win('feat',k);P.count(k==='ok'?'fOk':k==='mid'?'fRw':'fFail');P.log('feature',{k,why})}
function feature(P){const c=P.cfg,s=P.s;s.tok+=4+c.completude*.12;
 let amb=P.rand()>c.completude/100,gap=P.rand()<.2;const aluc=P.rand()<(c.tamanho-1)*.12;
 const stale=c.nivel<2&&P.rand()<Math.min(.6,s.drift*.08);
 const seguir=()=>P.path(['spec','plan','tasks'],amb?'mid':'ok',()=>{
  const impl=()=>P.path(['tasks','impl','code','pr'],(amb||gap||aluc||stale)?'mid':'ok',()=>{s.tok+=18+(c.tamanho-1)*3;
   if(stale){P.count('regr');P.flash('pr','alert');fim(P,'fail','leu spec velha e reintroduziu regra antiga');return}
   if(amb||gap||aluc){const det=c.ears?.97:.35;
    if(P.rand()<det){P.count('retrab');s.tok+=25;P.send('pr','impl','mid',()=>P.path(['impl','code','pr'],'ok',()=>{sincr();fim(P,'mid',amb?'ambiguidade achada no review':gap?'requisito sem tarefa':'tarefa grande alucinou')}),{ring:true});return}
    P.count('bug');P.flash('pr','alert');fim(P,'fail',amb?'agente adivinhou a regra':gap?'requisito sem tarefa':'alucinação passou no review');return}
   sincr();fim(P,'ok','de primeira')});
  if(gap&&c.analyze){s.tok+=1;P.count('anaFix');P.send('tasks','ana','mid',()=>P.send('ana','tasks','ok',()=>{gap=false;impl()}))}else{if(c.analyze)s.tok+=1;impl()}});
 const sincr=()=>{if(c.nivel>=1)P.path(['pr','sync','spec'],'ok')};
 P.send('intent','spec','ok',()=>{
  if(amb&&c.clarify&&P.rand()<.85){s.tok+=2;P.count('clar');P.send('spec','intent','mid',()=>P.send('intent','spec','ok',()=>{amb=false;seguir()}),{ring:true})}else seguir()})}
function hotfix(P){const c=P.cfg,s=P.s;P.count('hf');
 if(c.nivel===2){s.tok+=25;P.count('regen');P.send('hotfix','pr','mid',()=>P.path(['pr','sync','spec'],'mid',()=>P.path(['spec','plan','tasks','impl','code'],'ok')));return}
 if(c.nivel===1&&c.gate){P.send('hotfix','pr','ok',()=>P.path(['pr','sync','spec'],'ok'));return}
 P.send('hotfix','pr','fail',()=>{s.drift++;P.log('drift',{nivel:NIV[c.nivel]})})}
function converge(P){const s=P.s;if(s.drift<1)return;s.tok+=6;P.path(['pr','sync','spec'],'mid',()=>{s.drift--;s.driftReg++;P.count('driftFix');P.log('drift-corrigido')})}

const palco={
 nodes:[
  {id:'intent',label:'Intenção',x:.1,y:.16},{id:'spec',label:'spec.md',x:.36,y:.16},{id:'plan',label:'plan.md',x:.62,y:.16},{id:'tasks',label:'tasks.md',x:.88,y:.16},
  {id:'sync',label:'Sync spec',x:.36,y:.5},{id:'ana',label:'Analyze',x:.62,y:.5},{id:'impl',label:'Implementer',x:.88,y:.5},
  {id:'hotfix',label:'Hotfix',x:.1,y:.84},{id:'pr',label:'PR/Review',x:.36,y:.84},{id:'code',label:'Código',x:.62,y:.84}],
 edges:[{from:'intent',to:'spec'},{from:'spec',to:'plan'},{from:'plan',to:'tasks'},{from:'tasks',to:'ana',show:c=>c.analyze},{from:'tasks',to:'impl'},
  {from:'impl',to:'code'},{from:'code',to:'pr'},{from:'pr',to:'impl',dash:true,bend:-.12},{from:'hotfix',to:'pr'},{from:'pr',to:'sync'},{from:'sync',to:'spec'}],
 defaults:{features:4,completude:60,tamanho:2,hotfix:1,nivel:1,clarify:true,ears:true,analyze:true,gate:true,converge:false},
 controls:[
  {type:'range',key:'features',label:'Features por minuto',min:0,max:10},
  {type:'range',key:'completude',label:'Completude da spec',min:0,max:100,step:10,fmt:v=>v+'%'},
  {type:'range',key:'tamanho',label:'Tamanho das tarefas',min:1,max:5,fmt:v=>['','XS','S','M','L','XL'][v]},
  {type:'range',key:'hotfix',label:'Mudanças fora do fluxo/min',min:0,max:10},
  {type:'range',key:'nivel',label:'Nível de rigor',min:0,max:2,fmt:v=>NIV[v]},
  {type:'toggle',key:'clarify',label:'Clarify antes do plano'},
  {type:'toggle',key:'ears',label:'Critérios verificáveis (EARS)'},
  {type:'toggle',key:'analyze',label:'Analyze antes de implementar'},
  {type:'toggle',key:'gate',label:'Gate no PR: spec atualizada'},
  {type:'toggle',key:'converge',label:'Converge (checagem de drift)'}],
 presets:[
  {label:'Fluxo saudável',cfg:{}},
  {label:'Prompt vago (vibe)',cfg:{completude:10,clarify:false,ears:false,analyze:false,tamanho:5,nivel:0}},
  {label:'Derrubar o clarify',cfg:{clarify:false,completude:30}},
  {label:'Derrubar os critérios',cfg:{ears:false,completude:40}},
  {label:'Spec-first com hotfixes',cfg:{nivel:0,hotfix:6}},
  {label:'Spec-as-source',cfg:{nivel:2,hotfix:4}}],
 counters:[
  {key:'fC',label:'Features',get:P=>(P.c.fOk||0)+' de 1ª · '+(P.c.fRw||0)+' c/ retrabalho',dep:['fOk','fRw']},
  {key:'clar',label:'Perguntas no clarify'},
  {key:'bug',label:'Bugs em produção',tone:'fail'},
  {key:'regr',label:'Regressões (spec velha)',tone:'fail'},
  {key:'dC',label:'Drift',get:P=>P.s.drift+' oculto(s) · '+P.s.driftReg+' corrigido(s)',dep:['hf','driftFix'],tone:'fail'},
  {key:'tk',label:'Tokens',get:P=>Math.round(P.s.tok)+'k',dep:['fOk','fRw','fFail','regen']}],
 windows:[{key:'feat',label:'Últimas features',size:10}],
 legend:[['ok','entregue de primeira'],['mid','pergunta, retrabalho ou regeração'],['fail','bug, regressão ou mudança que pulou a spec']],
 configNome:'.specify + regras do time (simulação)',
 init(P){return {tok:0,drift:0,driftReg:0}},
 tick(P){const c=P.cfg;if(c.features>0)P.every('f',12/c.features,()=>feature(P));if(c.hotfix>0)P.every('h',12/c.hotfix,()=>hotfix(P));if(c.converge)P.every('cv',4,()=>converge(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('intent',{st:c.features>0?'on':'off',sub:c.clarify?'responde dúvidas':'só o prompt'});
  P.node('spec',{st:s.drift?'alert':c.completude>=70?'on':'mid',sub:s.drift?s.drift+' mentira(s)':c.completude+'% completa'});
  P.node('plan',{st:'on',sub:'o como'});
  P.node('tasks',{st:c.tamanho>=4?'mid':'on',sub:'tarefas '+['','XS','S','M','L','XL'][c.tamanho]});
  P.node('ana',{st:c.analyze?'on':'off',sub:c.analyze?(P.c.anaFix||0)+' furos':'desligado'});
  P.node('impl',{st:'on',sub:(P.c.retrab||0)+' retrabalho(s)'});
  P.node('code',{st:'idle',sub:'src/ + testes'});
  P.node('pr',{st:c.ears?'on':'mid',sub:c.ears?'gabarito EARS':'“parece certo”'});
  P.node('sync',{st:c.nivel===0?'off':(c.gate||c.converge||c.nivel===2)?'on':'mid',sub:c.nivel===0?'abandonada':c.converge?'converge ligado':c.gate?'gate no PR':'sem gate'});
  P.node('hotfix',{st:c.hotfix>0?(c.nivel===2||(c.nivel===1&&c.gate)?'on':'alert'):'off',sub:c.hotfix+'/min'})},
 configText(c){return [
  '# fluxo do time (estilo Spec Kit) — simulação didática',
  'nivel: '+NIV[c.nivel],
  'spec:',
  '  completude_minima: '+c.completude+'%',
  '  criterios: '+(c.ears?'EARS (QUANDO … O SISTEMA DEVE …)':'texto livre'),
  'etapas:',
  '  clarify: '+c.clarify+'      # /speckit.clarify',
  '  analyze: '+c.analyze+'      # /speckit.analyze',
  '  tamanho_tarefa: '+['','XS','S','M','L','XL'][c.tamanho],
  'governanca:',
  '  gate_pr_spec_atualizada: '+c.gate,
  '  converge_periodico: '+c.converge+'   # /speckit.converge',
  '# carga (simulação)',
  'features_por_min: '+c.features,
  'mudancas_fora_do_fluxo_por_min: '+c.hotfix].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const n=(P.c.fOk||0)+(P.c.fRw||0)+(P.c.fFail||0);
  if(n)t.push(`${n} feature(s): <b>${P.c.fOk||0}</b> de primeira, <b>${P.c.fRw||0}</b> com retrabalho, <b>${P.c.fFail||0}</b> com defeito em produção.`);
  if(P.c.clar)t.push(`O clarify fez <b>${P.c.clar}</b> pergunta(s) antes do plano: é o ponto mais barato para corrigir.`);
  if(P.c.bug)t.push(`<b>${P.c.bug}</b> bug(s) passaram${c.ears?'':' porque o review não tem gabarito verificável'}.`);
  if(s.drift)t.push(`A spec mente em <b>${s.drift}</b> ponto(s); cada feature nova tem chance de ler a regra velha.`);
  if(P.c.regr)t.push(`<b>${P.c.regr}</b> regressão(ões) por spec velha: o review aprovou, porque código e spec concordavam.`);
  if(c.nivel===2&&P.c.regen)t.push(`Spec-as-source: zero drift, mas <b>${P.c.regen}</b> regeração(ões) custaram tokens.`);
  t.push(`Custo até agora: <b>${Math.round(s.tok)}k</b> tokens (modelo ilustrativo).`);return t.join(' ')}
};

/* ---------- conteúdo migrado ---------- */
const CON=[
['Spec (especificação)','Documento que descreve o comportamento esperado de uma feature: o quê e por quê, nunca o como.','Histórias de usuário, regras de negócio, casos de borda, critérios de aceite e fora de escopo. Se aparecer Kafka ou JPA, está misturada com o plano.','Planta aprovada antes de chamar o pedreiro.','Como correspondente, quero simular a parcela máxima de um CPF, para ofertar um valor aprovável.','Toda mudança com regra de negócio ou que dure mais de uma sessão.'],
['Constituição','Princípios do projeto que valem para toda feature: arquitetura, testes, segurança, estilo.','No Spec Kit é memory/constitution.md; no Claude Code, o CLAUDE.md cumpre papel parecido. O plano é checado contra ela.','Código de obras da cidade: não muda por projeto.','Domínio não depende de Spring. Todo caso de uso tem teste antes do código.','Uma vez por projeto; revisada quando um princípio for quebrado de propósito.'],
['Critérios de aceite (EARS)','Frases verificáveis que dizem quando a feature está certa.','EARS (Easy Approach to Requirements Syntax), usado pelo Kiro: QUANDO gatilho, O SISTEMA DEVE resposta. Cada critério vira ao menos um teste.','Gabarito escrito antes da prova.','QUANDO a renda líquida for menor ou igual a zero, O SISTEMA DEVE responder 422 com MARGEM_INDISPONIVEL.','Em toda spec; sem eles não há verificação.'],
['Clarificação','Etapa em que o agente lista ambiguidades e você responde antes de planejar.','As respostas entram na spec. É o ponto mais barato para corrigir um mal-entendido.','O arquiteto perguntando se a porta abre para dentro ou para fora.','Arredondamento da parcela: HALF_EVEN ou truncar?','Antes do plano, sempre que houver regra numérica, estados ou integrações.'],
['Plano técnico','Como a spec será implementada nesta stack.','Arquitetura, contratos (OpenAPI), modelo de dados, pesquisa de alternativas e riscos. É aqui que entram Spring, Postgres e Feign.','Projeto executivo de engenharia.','Porta SimuladorMargem no domínio; adaptador REST; adaptador Feign para o core com timeout de 2 s.','Features com decisões técnicas; pode ser curto em mudanças pequenas.'],
['Tarefas','O plano quebrado em passos pequenos e verificáveis.','Cada tarefa tem entrada, saída e teste. A marca [P] indica o que pode rodar em paralelo, útil para vários implementers.','Cronograma de obra por etapa.','T003 [P] Teste do caso de uso: renda zero gera MargemIndisponivel.','Sempre que um agente vai implementar; tarefa grande é a principal causa de alucinação.'],
['Spec drift','Divergência entre o que a spec diz e o que o código faz.','Nasce quando hotfixes e mudanças pulam a spec. Spec desatualizada é pior que nenhuma: o agente confia nela.','Mapa antigo que ainda mostra uma ponte que caiu.','A taxa mudou em produção, a spec ainda diz a antiga, e a próxima feature reintroduz a taxa velha.','Risco central do spec-first; combata com gates no PR e checagem periódica (converge).'],
['Rastreabilidade','Ligação entre requisito, tarefa, teste e código.','IDs como RF-01 e T003 citados em testes e commits respondem “por que esse código existe?” e “o que quebra se a regra mudar?”.','Etiqueta em cada cabo de um quadro elétrico.','@DisplayName("RF-03: renda zero") no teste JUnit.','Domínios regulados, como crédito consignado, e auditoria.']];
const ST=[
['Constituir','/speckit.constitution','humano + agente','memory/constitution.md','## Princípios\nI.   Domínio sem dependência de framework\nII.  Teste antes do código em todo caso de uso\nIII. Integração externa com timeout e circuit breaker\nIV.  Log estruturado JSON, sem dado pessoal\nV.   Valores monetários em BigDecimal','Princípios versionados no repositório.',['spec']],
['Especificar','/speckit.specify','agente redige, humano revisa','specs/001-simulacao-margem/spec.md','# Simulação de margem consignável\n## História\nComo correspondente, quero simular a parcela\nmáxima de um CPF, para ofertar valor aprovável.\n## Requisitos\nRF-01 Parcela máx = 35% da renda líquida (hipotética)\nRF-02 Descontar parcelas ativas da margem\n## Critérios (EARS)\n+ QUANDO renda líquida <= 0 O SISTEMA DEVE responder 422\n## Fora de escopo\nContratação, averbação','Nenhuma tecnologia citada. Revisão humana obrigatória.',['intent','spec'],['intent','spec']],
['Clarificar','/speckit.clarify','agente pergunta, humano responde','spec.md, seção Clarificações','## Clarificações\nP: Parcelas de cartão consignado entram no desconto?\n+ R: Não nesta versão.\nP: Arredondamento?\n+ R: HALF_EVEN, 2 casas.\nP: Core bancário fora do ar?\n+ R: 503 com CORE_INDISPONIVEL.','Ambiguidades críticas resolvidas antes do plano.',['spec','intent'],['spec','intent'],'mid'],
['Planejar','/speckit.plan','agente, checado contra a constituição','plan.md, data-model.md, contracts/','## Arquitetura\ndomain/   SimuladorMargem, Margem (VO)\napp/      SimularMargemUseCase\nadapters/ in: REST   out: CoreBancarioFeign\n## Constitution check\n+ I   ok  domínio sem Spring\n+ III ok  Resilience4j, timeout 2s\n## Contrato\nPOST /v1/margens/simulacoes -> 200 | 422 | 503','Toda violação da constituição precisa de justificativa escrita.',['plan'],['spec','plan']],
['Tarefas','/speckit.tasks','agente','tasks.md','T001     VO Margem com BigDecimal\nT002 [P] Teste RF-01: 35% da renda\nT003 [P] Teste: renda <= 0 -> 422\nT004     Implementar SimuladorMargem\nT005     Porta CoreBancario + adapter Feign\nT006 [P] Teste: core fora -> 503\nT007     Controller + contrato OpenAPI','[P] marca tarefas independentes, que podem ir para implementers diferentes.',['tasks'],['plan','tasks']],
['Analisar','/speckit.analyze','agente revisor','relatório, não altera arquivos','ANALYSIS\nok    RF-01 coberto por T002\n~ FAIL  RF-02 sem tarefa de teste\n~ WARN  plano cita cache; spec não pede\n→ adicionar T008 [P] Teste RF-02','Rode antes de implementar: inconsistência aqui custa minutos; depois, dias.',['ana'],['tasks','ana'],'mid'],
['Implementar','/speckit.implement','agentes implementer','src/ e testes','[T001] done\n[T002] red -> green\n[T003] red -> green\n[T004] done\n[T005] done  (timeout 2s)\n[T006] red -> green\n[T007] done\n[T008] red -> green      8/8 testes','Cada tarefa fecha com teste verde; em paralelo onde houver [P].',['impl','code'],['tasks','impl','code']],
['Convergir','/speckit.converge','agente','tarefas novas para lacunas','CONVERGE\ncódigo × spec × plan × tasks\n~ gap: RF-02 sem log de auditoria\n→ T009 Registrar consulta (sem CPF em claro)','Loop de convergência do Spec Kit (jun/2026): compara código com spec, plano e tarefas e acrescenta tarefas para o que falta.',['sync'],['code','pr','sync'],'mid'],
['Verificar e evoluir','review + PR','humano + agente revisor','PR com spec e código juntos','Checklist do PR\n[x] Todo critério EARS tem teste\n[x] Nenhuma regra fora do domínio\n[x] Spec e código dizem a mesma coisa\nMudança futura (margem 40%):\n  1. spec.md  2. plan e tasks  3. código','Em spec-anchored, mudança de comportamento começa pela spec.',['pr','sync','spec'],['pr','sync','spec']]];
const IT=[
['obj','Objetivo e porquê',10,'## Objetivo\nOfertar só valores aprováveis ao correspondente.','Otimizou para o caso errado: a simulação virou endpoint de contratação.'],
['rn','Regras de negócio',15,'## Regras\nRF-01 parcela máx = 35% da renda líquida (hipotética)\nRF-02 descontar parcelas ativas','Regra inventada: usou 30% da renda bruta, o padrão mais comum que encontrou.'],
['borda','Casos de borda',15,'## Casos de borda\n- renda <= 0\n- margem 100% comprometida\n- CPF sem vínculo','Renda zero com parcelas ativas devolveu parcela negativa.'],
['ears','Critérios de aceite (EARS)',20,'## Critérios\nQUANDO renda <= 0 O SISTEMA DEVE responder 422\nQUANDO core indisponível O SISTEMA DEVE responder 503','Sem critério verificável, o review aprovou porque “parece certo”; testes só do caminho feliz.'],
['nf','Requisitos não funcionais',10,'## Não funcionais\np95 < 300 ms; log estruturado sem CPF em claro','Chamada ao core sem timeout e CPF completo no log.'],
['fora','Fora de escopo',10,'## Fora de escopo\nContratação, averbação, cartão consignado','O agente foi além do pedido: 14 arquivos extras e uma migração Flyway não solicitada.'],
['arq','Restrições e constituição',10,'## Restrições\nHexagonal: regra no domínio, sem Spring','O cálculo foi parar no controller, acoplado ao Spring e sem teste unitário.'],
['clar','Ambiguidades esclarecidas',10,'## Clarificações\nArredondamento HALF_EVEN, 2 casas','Assumiu HALF_UP; diferença de centavos em 3% das simulações.']];
const EV=['novo campo tipo de vínculo','hotfix: timeout 2s para 1s','margem passa a 40%','novo canal: app','regra de cartão entra','renomeia código de erro','limite por idade','cache de 5 min','hotfix: arredondamento','novo convênio','remove canal antigo','auditoria de consultas'];
const QZ=[
['Onde deve ficar “a simulação chama o core via Feign com timeout de 2 s”?','plan.md','É uma decisão de como, nesta stack: plano. A spec diria só “se o core não responder, retornar 503”. A constituição traria o princípio geral: toda integração tem timeout.'],
['Spec-anchored, três meses depois: a margem vai de 35% para 40%. Qual a ordem certa?','Spec, depois plano e tarefas, depois código','Em spec-anchored a mudança de comportamento começa na spec; plano e tarefas derivam dela; o código vem por último.'],
['Qual a maior virtude de “QUANDO renda <= 0 O SISTEMA DEVE responder 422”?','É verificável e vira teste direto','O ganho do EARS é a verificabilidade: gatilho e resposta observáveis. O “pronto” deixa de ser opinião.'],
['Spec-first, um ano, 10 mudanças, nenhuma refletida na spec. O que um agente novo faz ao ler a spec?','Reintroduz comportamento antigo com confiança','Spec desatualizada é pior que nenhuma: o agente a trata como verdade e “corrige” o código de volta ao passado.'],
['A spec estava completa, mas a regra foi parar no controller. O que faltou?','Restrição de arquitetura na constituição e checagem no analyze e no review','Onde o código mora é decisão de arquitetura, não de comportamento. Precisa estar na constituição e ser verificada antes (analyze) e depois (review).'],
['Em qual caso o SDD completo provavelmente não compensa?','Script para limpar logs locais','Descartável e de baixo risco: a cerimônia custa mais que o código.']];

window.TEMA={
id:'sdd',titulo:'Spec-Driven Development com agentes',curto:'SDD com agentes',alvo:4,
premissa:'Nível assumido: intermediário (usa agentes no dia a dia). Feature de exemplo hipotética (simulação de margem consignável); números do palco são um modelo ilustrativo. Ferramentas: estado em dez/2026.',
palco,
inicio:{titulo:'A spec é o mapa; o código é o território',
 lead:'Com agentes, escrever código ficou barato. O que ficou escasso é intenção clara. SDD transforma essa intenção num artefato versionado (spec) que guia plano, tarefas, implementação e verificação, e para onde toda mudança volta.',
 pontos:[['Ambiguidade','Prompt vago faz o agente adivinhar, e ele adivinha o padrão mais comum, não a sua regra.'],
  ['Contexto que evapora','Decisões ficam no chat e somem na próxima sessão. A spec é memória versionada.'],
  ['Sem critério de pronto','Sem critérios de aceite, “está pronto” é opinião. Com eles, review e testes têm gabarito.'],
  ['O risco novo: drift','Spec que não acompanha o código mente com autoridade. O nível de rigor (first, anchored, as-source) decide quem paga essa conta.']]},
labIntro:'Cada feature anda pela esteira: Intenção → spec → plano → tarefas → implementer → código → PR. Mudanças fora do fluxo (hotfixes) entram pelo canto. Abaixo dos controles, os simuladores do lab antigo: escreva a spec, veja 12 meses de drift e calcule quanto rigor a mudança merece.',

context:[
 {titulo:'Vibe coding: só o prompt',cfg:{completude:10,clarify:false,ears:false,analyze:false,tamanho:5,nivel:0,hotfix:0,features:6},
  texto:'Uma frase no chat e uma tarefa gigante. O agente adivinha regras, ninguém tem gabarito para revisar.',olhe:'a janela de features ficando vermelha e o contador de bugs.',foco:['intent','impl']},
 {titulo:'Spec escrita, ainda vaga',cfg:{completude:50,clarify:false,ears:false,analyze:false,tamanho:3,nivel:0,hotfix:0,features:6},
  texto:'Agora existe uma spec.md, mas com lacunas e critérios em texto livre (“deve ser rápido”). Parte dos defeitos é achada, parte vaza.',olhe:'tokens violetas (retrabalho) misturados com vermelhos.',foco:['spec','pr']},
 {titulo:'Clarify, EARS e tarefas pequenas',cfg:{completude:60,clarify:true,ears:true,analyze:true,tamanho:2,nivel:0,hotfix:0,features:6},
  texto:'O agente pergunta antes de planejar, os critérios viram testes e o analyze acha requisito sem tarefa. Quase tudo sai de primeira.',olhe:'tokens voltando da spec para a Intenção (perguntas) e a janela azul.',foco:['intent','ana','pr']},
 {titulo:'Seis meses depois: hotfixes',cfg:{completude:60,clarify:true,ears:true,analyze:true,tamanho:2,nivel:0,hotfix:6,features:4},
  texto:'Spec-first: a spec foi abandonada depois da entrega. Hotfixes vão direto ao código e a spec passa a mentir. Features novas leem a regra velha e o review aprova, porque código e spec concordam.',olhe:'o contador de drift e as regressões vermelhas.',foco:['hotfix','spec']},
 {titulo:'Spec-anchored com gate no PR',cfg:{nivel:1,gate:true,converge:true,hotfix:6,features:4},
  texto:'Toda mudança de comportamento passa pela spec: o PR exige spec atualizada, e o converge periódico acha o que escapou.',olhe:'tokens subindo de PR → Sync → spec e o drift zerando.',foco:['pr','sync','spec']},
 {titulo:'Spec-as-source: o outro extremo',cfg:{nivel:2,hotfix:6,features:4},
  texto:'Ninguém edita código: muda-se a spec e regenera. Zero drift, mas cada hotfix custa uma regeração, e geração determinística ainda é imatura.',olhe:'tokens violetas de regeração e o contador de tokens.',foco:['hotfix','spec','code']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['A rota do SDD','<ol><li><b>Intenção</b>: problema de negócio em linguagem humana, ainda vago.</li><li><b>Spec</b>: o quê e o porquê: histórias, regras, casos de borda, critérios verificáveis, fora de escopo. Sem tecnologia.</li><li><b>Plano</b>: o como: arquitetura, contratos, dados, checados contra a constituição.</li><li><b>Tarefas</b>: passos pequenos, ordenados e testáveis.</li><li><b>Código</b>: o agente implementa tarefa a tarefa, com testes dos critérios.</li><li><b>Verificação</b>: review e testes contra a spec. Divergência corrige o código ou volta para a spec.</li></ol>'],
  ['Três níveis de rigor (Birgitta Böckeler, Thoughtworks)','<p><b>Spec-first</b>: escrita antes, guia a implementação e depois é abandonada. Fácil de adotar; envelhece sem ninguém perceber.</p><p><b>Spec-anchored</b>: vive ao lado do código; toda mudança de comportamento passa primeiro por ela. Exige PRs que revisam spec e código juntos. É onde está o valor hoje.</p><p><b>Spec-as-source</b>: humanos só editam a spec; o código é gerado e marcado “não edite”. Depende de geração determinística e verificação forte, ainda imaturas.</p>'],
  ['O que mudou em 2026 (estado em dez/2026)','<ul><li><b>GitHub Spec Kit</b> saiu do 0.x: 1.0.0 em 21/08/2026 (“aniversário”, não design congelado). No ano: sistema de extensões (fev), presets (mar), motor de workflows (abr), <code>/speckit.converge</code> (jun, compara código com spec, plano e tarefas e acrescenta tarefas), Copilot inicializado com skills por padrão (ago), servidor MCP local experimental (out–nov).</li><li><b>Kiro</b> (AWS): GA em nov/2025 com CLI; em 2026 ganhou web e mobile, agentes paralelos, steering global e “Powers”; specs requirements-first, design-first e de bugfix.</li><li>O mercado migra de spec-first para spec-anchored (specs vivas, checagem de drift). Spec-as-source segue o nível mais difícil.</li><li>Padrões ao redor: revisão por agente com contexto limpo, times de agentes com papéis (BMAD), testes que falham como spec.</li></ul><p class="muted">Ecossistema muda rápido: confira o changelog antes de adotar.</p>'],
  ['Trilha de 30 min por dia (7 dias)','<ol><li>Contexto: as seis cenas.</li><li>Passos: uma feature do início ao fim.</li><li>Lab: escreva a spec e rode o agente.</li><li>Lab: drift em 12 meses, por nível.</li><li>Cenários: aposte.</li><li>Biblioteca: cases, antipadrões e ferramentas.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Os blocos de todo fluxo SDD',intro:'As ferramentas mudam os nomes; os papéis se repetem.',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> <code>${c[4].replace(/</g,'&lt;')}</code></p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões frequentes',head:['Confusão','Como separar'],rows:[
  ['Spec ou plano?','Spec é o quê e o porquê, estável se a stack mudar. Plano é o como. Teste rápido: trocar Postgres por Oracle muda a spec? Se sim, ela está contaminada.'],
  ['Spec ou história do Jira?','A história fala com o negócio e pode ser ampla. A spec é mais precisa e verificável, escrita para humano e agente executarem contra ela.'],
  ['Spec ou testes?','Testes verificam exemplos; a spec explica a regra e o porquê. Os critérios de aceite são a ponte: cada um vira teste.'],
  ['Constituição ou CLAUDE.md?','A mesma ideia de contexto permanente. A constituição foca em princípios não negociáveis; o arquivo do agente mistura comandos, convenções e atalhos.']]}],

passosCfg:{features:3,hotfix:0},
passos:[
 {titulo:'Uma feature do início ao fim',intro:'Feature hipotética: simulação de margem consignável num serviço Java/Spring hexagonal. Comandos no estilo do GitHub Spec Kit; o fluxo vale para qualquer harness.',
  passos:ST.map((s,i)=>({t:(i+1)+'. '+s[0],d:`<code>${s[1]}</code> · ${s[2]} · produz <code>${s[3]}</code>`,code:s[4],hl:'auto',gate:s[5],foco:s[6],caminho:s[7],tipo:s[8]}))},
 {titulo:'Uma mudança de regra (anchored)',intro:'Três meses depois, a margem hipotética passa de 35% para 40%.',passos:[
  {t:'1. A mudança começa na spec',d:'RF-01 é editado na spec.md, com motivo e data. O PR de spec é revisado por quem é dono da regra.',code:'- RF-01 Parcela máx = 35% da renda líquida\n+ RF-01 Parcela máx = 40% da renda líquida (vigência 2027-01-01)',hl:'auto',foco:['intent','spec'],caminho:['intent','spec']},
  {t:'2. Plano e tarefas derivam',d:'Plano: nenhuma mudança de arquitetura. Tarefas: T010 teste com 40%, T011 vigência por data.',foco:['plan','tasks'],caminho:['spec','plan','tasks']},
  {t:'3. Código por último',d:'O implementer faz T010 e T011; o review confere contra a spec nova.',foco:['impl','code','pr'],caminho:['tasks','impl','code','pr']},
  {t:'4. O hotfix que tenta pular',d:'Um hotfix muda o arredondamento direto no código. O gate do PR barra: “comportamento mudou e a spec não”. Ou atualiza a spec, ou registra a dívida.',foco:['hotfix','pr','sync'],caminho:['hotfix','pr','sync','spec'],gate:'PR com mudança de comportamento sem spec atualizada não faz merge',tipo:'mid'}]}],

cenarios:[
 Q('Prompt de uma linha, critérios em texto livre, sem clarify e tarefas XL. Como saem as features?',['Quase todas certas: o modelo é bom','Muitas com bug em produção, porque o review não tem gabarito','Todas com retrabalho, nenhum bug','O agente se recusa a implementar'],1,
  'O agente adivinha o padrão mais comum; sem critério verificável o review aprova “porque parece certo”.',
  {titulo:'Vibe coding',situacao:'Completude 10%, sem clarify, sem EARS, tarefas XL.',skill:'criterios',setup:{completude:10,clarify:false,ears:false,analyze:false,tamanho:5,nivel:1,hotfix:0,features:8},rotulo:'só o prompt',
   ate:P=>(P.c.bug||0)>=2,tempo:18,resultado:P=>`${P.c.bug||0} bug(s) em produção, ${P.c.fOk||0} de primeira.`,
   erros:['Achar que um modelo melhor resolve ambiguidade: ele só adivinha com mais confiança.','Escrever critério “deve ser rápido”: não vira teste.']}),
 Q('Spec 30% completa, mas com clarify ligado. Onde as ambiguidades aparecem?',['Em produção','No review','Antes do plano, como perguntas à Intenção','Em lugar nenhum'],2,
  'O clarify transforma ambiguidade em pergunta barata. Cada resposta entra na spec.',
  {titulo:'Clarify ligado',situacao:'Spec vaga, clarify antes do plano.',skill:'clarify',setup:{completude:30,clarify:true,ears:true,analyze:true,tamanho:2,hotfix:0,features:8},rotulo:'clarify',
   ate:P=>(P.c.clar||0)>=2,tempo:14,resultado:P=>`${P.c.clar||0} pergunta(s) respondidas; ${P.c.bug||0} bug(s).`,
   erros:['Pular o clarify para “ganhar tempo”: o agente escolhe por você, em silêncio.','Responder no chat e não gravar na spec: a resposta evapora.']}),
 Q('Tudo ligado, mas tarefas XL (“T001 implementar a feature”). O que sobe?',['Nada','Retrabalho: o agente alucina no meio e o diff fica difícil de revisar','Perguntas no clarify','Drift'],1,
  'Tarefa grande é a principal causa de alucinação. Tarefas pequenas, com teste, dão diff revisável.',
  {titulo:'Tarefas gigantes',situacao:'Tamanho XL.',skill:'camadas',setup:{tamanho:5,completude:90,hotfix:0,features:8},rotulo:'tarefas XL',
   ate:P=>(P.c.retrab||0)>=3,tempo:14,resultado:P=>`${P.c.retrab||0} ciclo(s) de retrabalho.`,
   erros:['Medir progresso por tarefa concluída: tarefa XL “concluída” esconde metade da feature.','Achar que paralelizar resolve: tarefas grandes conflitam entre implementers.']}),
 Q('Spec-first com 6 hotfixes por minuto. Depois de um tempo, o que acontece com features novas?',['Nada: a spec é só histórico','Leem a regra velha e reintroduzem comportamento antigo, e o review aprova','O review barra todas','O agente percebe o drift sozinho'],1,
  'Spec desatualizada é pior que nenhuma: o agente confia nela, e o review confere contra ela.',
  {titulo:'Drift no spec-first',situacao:'Spec abandonada após a entrega; hotfixes direto no código.',skill:'drift',setup:{nivel:0,hotfix:6,features:5,converge:false},rotulo:'spec-first + hotfix',
   ate:P=>(P.c.regr||0)>=1,tempo:24,resultado:P=>`Drift oculto: ${P.s.drift}; ${P.c.regr||0} regressão(ões) aprovadas no review.`,
   erros:['Confiar no review: ele compara com a spec, que está errada.','Achar que drift é só documentação desatualizada: vira bug quando um agente lê.']}),
 Q('Spec-anchored, mas sem gate no PR e sem converge. Os hotfixes…',['Atualizam a spec sozinhos','Pulam a spec e criam drift, como no spec-first','São barrados','Regeram o código'],1,
  'Anchored é disciplina, não ferramenta. Sem gate, o hotfix urgente é exatamente o furo.',
  {titulo:'Anchored sem gate',situacao:'Nível anchored, gate e converge desligados.',skill:'drift',setup:{nivel:1,gate:false,converge:false,hotfix:6,features:3},rotulo:'sem gate',
   ate:P=>P.s.drift>=3,tempo:10,resultado:P=>`${P.s.drift} mudança(s) pularam a spec.`,
   erros:['Declarar “somos spec-anchored” sem nenhum controle no PR.','Proibir hotfix: o certo é exigir spec ou registrar a dívida.']}),
 Q('Spec-as-source com hotfixes frequentes. Qual o preço?',['Drift alto','Zero drift, mas cada mudança custa uma regeração (tokens e risco de não determinismo)','Nenhum','Mais perguntas no clarify'],1,
  'O custo muda de lugar: da memória do time para a geração e a verificação.',
  {titulo:'Spec-as-source',situacao:'Só a spec é editada; o código é regenerado.',skill:'drift',setup:{nivel:2,hotfix:6,features:3},rotulo:'as-source',
   ate:P=>(P.c.regen||0)>=3,tempo:10,resultado:P=>`${P.c.regen||0} regeração(ões), drift ${P.s.drift}, ${Math.round(P.s.tok)}k tokens.`,
   erros:['Achar que regenerar é grátis.','Usar as-source em domínio regulado sem verificação forte.']}),
 Q('Analyze desligado. Um requisito ficou sem tarefa. Onde isso aparece?',['No analyze','No review, se houver gabarito, ou em produção','No clarify','Nunca'],1,
  'O analyze cruza spec, plano e tarefas antes de implementar. Sem ele, o furo só aparece depois.',
  {titulo:'Sem analyze',situacao:'Requisitos sem tarefa chegam à implementação.',skill:'camadas',setup:{analyze:false,ears:false,completude:100,tamanho:1,hotfix:0,features:8},rotulo:'sem analyze',
   ate:P=>((P.c.bug||0)+(P.c.retrab||0))>=2,tempo:18,resultado:P=>`${P.c.retrab||0} retrabalho(s) e ${P.c.bug||0} bug(s) por requisito sem tarefa.`,
   erros:['Rodar analyze depois de implementar.','Achar que spec completa basta: o furo pode estar na quebra em tarefas.']})],

skills:[
 {id:'camadas',nome:'Spec, plano e tarefas',curto:'Camadas',
  main:Q('Tarefas XL com spec completa. O que o palco mostra no PR?',['Tudo azul','Retrabalho voltando ao Implementer','Perguntas à Intenção'],1,'Tarefa grande alucina no meio.',
   {setup:{tamanho:5,completude:90,hotfix:0,features:8},rotulo:'tarefas XL',ate:P=>(P.c.retrab||0)>=2,tempo:18,resultado:P=>`${P.c.retrab||0} retrabalho(s).`}),
  nar:Q('“Usar Feign com timeout de 2 s” fica em qual arquivo?',['spec.md','plan.md','constitution.md'],1,'É o como desta stack.'),
  devil:Q('Separar spec, plano e tarefas não é burocracia? Um documento só resolve.',['Resolve','Não: a spec sobrevive à troca de stack, o plano não; e tarefas pequenas são o que o agente executa sem alucinar','Só em time grande'],1,'Camadas com ciclos de vida diferentes.'),
  explica:'<b>Spec</b> = o quê e o porquê (sem tecnologia). <b>Plano</b> = o como, checado contra a constituição. <b>Tarefas</b> = passos pequenos, com teste, marcando [P] o que roda em paralelo. <b>Analyze</b> cruza os três antes de implementar.',
  reteste:Q('Trocar Oracle por Postgres muda qual camada?',['Spec','Plano (e tarefas)','Nenhuma'],1,'Se mudar a spec, ela estava contaminada.'),
  tarefa:{texto:'Spec completa, mas tarefas XL. Faça as <b>últimas 5 features</b> saírem <b>de primeira</b>.',setup:{tamanho:5,completude:80,clarify:true,ears:true,analyze:true,hotfix:0,features:8},restricao:c=>c.features>=4,
   check:P=>{const w=last(P.w.feat,5);return w.length===5&&w.every(x=>x==='ok')},dica:'O problema está no tamanho do que o agente recebe de uma vez.',ok:'Tarefas pequenas, diff revisável.'}},
 {id:'clarify',nome:'Clarify: perguntar antes de planejar',curto:'Clarify',
  main:Q('Spec 30% completa com clarify. Para onde vão as ambiguidades?',['Produção','Viram perguntas à Intenção, antes do plano','Review'],1,'Perguntar é o ponto mais barato.',
   {setup:{completude:30,clarify:true,hotfix:0,features:8,tamanho:1},rotulo:'clarify',ate:P=>(P.c.clar||0)>=3,tempo:10,resultado:P=>`${P.c.clar||0} pergunta(s).`}),
  nar:Q('Qual dúvida o clarify deve levantar na simulação de margem?',['Qual linguagem usar','Arredondamento: HALF_EVEN ou truncar?','Nome da branch'],1,'Regra numérica ambígua é a candidata clássica.'),
  devil:Q('O agente já é bom; perguntar não só atrasa?',['Só atrasa','Não: sem pergunta ele escolhe em silêncio o padrão mais comum, e o erro aparece em produção','Depende do modelo'],1,'Pergunta custa segundos; retrabalho custa ciclos.'),
  explica:'O <b>clarify</b> lista ambiguidades da spec e você responde <b>antes do plano</b>. As respostas entram na spec (seção Clarificações), então não evaporam com o chat.',
  reteste:Q('Você respondeu as dúvidas no chat, mas não na spec. Na próxima sessão…',['O agente lembra','A resposta evaporou; a dúvida volta','Tanto faz'],1,'Spec é memória versionada.'),
  tarefa:{texto:'Spec 20% completa. Faça as <b>últimas 6 features</b> terem <b>no máximo 1</b> que não saiu de primeira, <b>sem aumentar a completude</b>.',setup:{completude:20,clarify:false,ears:true,analyze:true,tamanho:1,hotfix:0,features:8},restricao:c=>c.completude<=20,
   check:P=>{const w=last(P.w.feat,6);return w.length===6&&w.filter(x=>x!=='ok').length<=1},dica:'Se você não pode escrever mais, deixe o agente perguntar.',ok:'Ambiguidade virou pergunta, não bug.'}},
 {id:'criterios',nome:'Critérios verificáveis (EARS)',curto:'EARS',
  main:Q('Critérios em texto livre. O que o review faz com defeitos?',['Pega quase todos','Deixa passar a maioria','Barra tudo'],1,'Sem gabarito, review é opinião.',
   {setup:{ears:false,completude:40,clarify:false,hotfix:0,features:8},rotulo:'sem EARS',ate:P=>(P.c.bug||0)>=2,tempo:18,resultado:P=>`${P.c.bug||0} bug(s) passaram.`}),
  nar:Q('Qual critério é verificável?',['O sistema deve ser rápido','QUANDO renda <= 0 O SISTEMA DEVE responder 422','A tela deve ser amigável'],1,'Gatilho e resposta observáveis.'),
  devil:Q('Se temos testes, para que critérios na spec?',['Não precisa','Os critérios dizem o que testar e por quê; testes sem eles cobrem só o caminho feliz que o agente imaginou','É redundante'],1,'Critério é o gabarito; teste é a correção.'),
  explica:'<b>EARS</b>: QUANDO gatilho, O SISTEMA DEVE resposta. Cada critério vira pelo menos um teste e o review passa a ter gabarito. IDs (RF-01) nos testes dão rastreabilidade.',
  reteste:Q('“Deve suportar alto volume” vira o quê em EARS?',['Fica assim','QUANDO houver 200 req/s O SISTEMA DEVE responder com p95 < 300 ms','Some da spec'],1,'Número e condição observáveis.'),
  tarefa:{texto:'Spec 40% completa e <b>sem clarify</b>. Faça as <b>últimas 8 features</b> saírem <b>sem nenhum bug em produção</b>.',setup:{ears:false,completude:40,clarify:false,analyze:true,tamanho:2,hotfix:0,features:8},restricao:c=>!c.clarify&&c.completude<=40,
   check:P=>{const w=last(P.w.feat,8);return w.length===8&&!w.includes('fail')},dica:'Você não pode perguntar nem escrever mais. O que dá gabarito ao review?',ok:'Retrabalho aceito; bug em produção, não.'}},
 {id:'drift',nome:'Níveis de rigor e drift',curto:'Drift',
  main:Q('Spec-first e 6 hotfixes/min. O que cresce?',['Perguntas','Drift oculto e, depois, regressões','Tokens de regeração'],1,'Mudança fora do fluxo, spec mentindo.',
   {setup:{nivel:0,hotfix:6,features:3},rotulo:'spec-first',ate:P=>P.s.drift>=3,tempo:8,resultado:P=>`Drift oculto: ${P.s.drift}.`}),
  nar:Q('Em spec-anchored, a margem muda. Primeira edição em…',['Código','spec.md','Testes'],1,'Comportamento começa na spec.'),
  devil:Q('Então spec-as-source é o melhor nível, já que não tem drift?',['É','Não: o custo vai para regeração e verificação, ainda imaturas; anchored é o ponto de equilíbrio hoje','Só falta ferramenta'],1,'Cada nível troca um custo por outro.'),
  explica:'<b>Spec-first</b>: spec abandonada após a entrega → drift. <b>Spec-anchored</b>: mudança de comportamento começa na spec; precisa de <b>gate no PR</b> (spec atualizada ou dívida registrada) e checagem periódica (<code>/speckit.converge</code>). <b>Spec-as-source</b>: só a spec é editada; zero drift, custo de regeração.',
  reteste:Q('Drift já acumulado: o que zera?',['Gate no PR','Checagem periódica que acha e corrige (converge) ou um mutirão de reconciliação','Mais features'],1,'Gate evita o novo; converge limpa o velho.'),
  tarefa:{texto:'Spec-first com 6 hotfixes/min. Passe por <b>6 hotfixes</b> terminando com <b>zero drift oculto</b>, sem desligar os hotfixes.',setup:{nivel:0,hotfix:6,features:2,gate:false,converge:false},restricao:c=>c.hotfix>=4,
   check:(P,b)=>((P.c.hf||0)-(b.c.hf||0))>=6&&P.s.drift===0,dica:'Mude o nível e ponha um gate. Drift que já entrou precisa de checagem periódica (ou “Reiniciar palco”).',ok:'Toda mudança passa pela spec.'}}],

diagnostico:[
 Q('“Timeout de 2 s no cliente Feign” pertence a…',['spec.md','plan.md','tasks.md','Nenhum','Não sei'],1,'',{skill:'camadas'}),
 Q('Qual etapa transforma ambiguidade em pergunta antes do plano?',['analyze','clarify','implement','review','Não sei'],1,'',{skill:'clarify'}),
 Q('“QUANDO renda <= 0 O SISTEMA DEVE responder 422” é…',['Plano','Critério de aceite verificável (EARS)','Tarefa','Constituição','Não sei'],1,'',{skill:'criterios'}),
 Q('Em spec-first, depois de um ano de hotfixes, a spec…',['Continua confiável','Mente, e agentes a seguem','É regenerada','Vira código','Não sei'],1,'',{skill:'drift'})],

final:{pergunta:Q('Olhe o palco: prompt vago, sem clarify, sem EARS, tarefas XL, spec-first com hotfixes. O que você muda <b>primeiro</b>?',['Spec-as-source','Critérios verificáveis no review, porque hoje bugs estão chegando em produção sem gabarito','Mais features por minuto','Converge'],1,'Primeiro o gabarito que segura defeito; depois clarify e tarefas pequenas; depois o nível e o gate para o drift.',
  {setup:{completude:20,clarify:false,ears:false,analyze:false,tamanho:5,nivel:0,hotfix:4,features:6},rotulo:'esteira em pane',tempo:4}),
 tarefa:{texto:'Recupere a esteira sem subir a completude acima de 40%: <b>últimas 8 features sem bug nem regressão</b>, <b>drift oculto zero</b> e pelo menos <b>3 hotfixes</b> processados.',
  setup:{completude:20,clarify:false,ears:false,analyze:false,tamanho:5,nivel:0,hotfix:4,features:6,gate:false,converge:false},restricao:c=>c.completude<=40&&c.hotfix>=2,
  check:(P,b)=>{const w=last(P.w.feat,8);return w.length===8&&!w.includes('fail')&&P.s.drift===0&&((P.c.hf||0)-(b.c.hf||0))>=3},
  dica:'EARS, clarify, analyze, tarefas pequenas, nível anchored com gate e converge para o drift que já entrou.',ok:'Intenção clara, verificada e ancorada.'}},

casos:[
 {tipo:'grupo',titulo:'Três casos, complexidade crescente',blocos:[{tipo:'acordeao',intro:'Casos hipotéticos montados para o contexto Java/Spring, consignado e fluxo multiagente. Não são relatos reais.',itens:[
  ['Simples: endpoint novo','<p><b>Contexto.</b> Serviço de convênios precisa de GET /convenios/{id}/regras. <b>Problema.</b> Feature pequena, mas com 2 regras e 3 erros possíveis. <b>Objetivo.</b> Entregar em uma sessão, com testes. <b>Restrições.</b> Não mexer no modelo de dados.</p><p><b>Solução.</b> Spec leve num só arquivo: objetivo, 4 critérios EARS, fora de escopo. Sem plano separado.</p><ol><li>Escreve uma spec.md curta</li><li>O agente gera testes a partir dos critérios</li><li>O agente implementa</li><li>O review olha só os critérios</li></ol><p><b>Decisão-chave.</b> SDD completo seria cerimônia demais; um prompt direto pularia os erros 404 e 422. <b>Alternativas.</b> Prompt direto (rápido, sem erros tratados) e SDD completo (lento para o tamanho). <b>Resultado.</b> Entrega em uma sessão, 4 de 4 critérios com teste. <b>Aprendizado.</b> Rigor proporcional ao risco.</p>'],
  ['Profissional: regra de margem','<p><b>Contexto.</b> A squad do consignado precisa da simulação de margem do Passo a passo, integrada ao core. <b>Problema.</b> Regra numérica sensível, integração externa, auditoria. <b>Objetivo.</b> Zero divergência de centavos com o core e rastreabilidade. <b>Restrições.</b> Hexagonal obrigatória; dados pessoais fora do log.</p><p><b>Solução.</b> Fluxo completo: constitution, specify, clarify, plan, tasks, analyze, implement.</p><ol><li>Clarify resolve arredondamento e cartão</li><li>O plano é checado contra a constituição</li><li>Tarefas com [P] para dois implementers</li><li>Analyze encontra um requisito sem teste</li><li>IDs RF nos testes para auditoria</li></ol><p><b>Decisão-chave.</b> Clarify antes do plano: a pergunta sobre arredondamento evita o bug mais caro. <b>Alternativas.</b> Spec leve (perde rastreabilidade) e spec-as-source (imaturo para domínio regulado). <b>Resultado.</b> Uma passada de review; regra auditável. <b>Aprendizado.</b> Em domínio regulado o maior ganho é rastreabilidade, não velocidade.</p>'],
  ['Complexo: legado e vários agentes','<p><b>Contexto.</b> Aplicação legada em uso, sem testes e com regras espalhadas. Objetivo: refatorar e conferir regras contra as histórias. <b>Problema.</b> Não existe spec: o código é a única verdade, e talvez esteja errado. <b>Restrições.</b> Sem downtime; orçamento mensal de créditos de IA; muitos devs com práticas diferentes.</p><p><b>Solução.</b> SDD reverso: o agente gera a spec a partir do código, humanos validam divergências contra as histórias, testes de caracterização travam o comportamento e a refatoração segue em tarefas pequenas.</p><ol><li>O agente lê o módulo e propõe uma spec.md “como é”</li><li>Diff entre a spec extraída e as histórias: lista de divergências</li><li>O negócio decide: bug ou regra real</li><li>Testes de caracterização congelam o comportamento</li><li>O orchestrator distribui tarefas [P] aos implementers</li><li>A spec vira anchored: PRs exigem spec atualizada</li></ol><p><b>Decisão-chave.</b> Separar “como é” de “como deveria ser” antes de refatorar. <b>Alternativa.</b> Reescrever do zero (alto risco de perder regra implícita). <b>Aprendizado.</b> A spec pode nascer do código, desde que um humano valide.</p>']]}]},
 {tipo:'grupo',titulo:'Onde SDD dá errado (antipadrões)',blocos:[{tipo:'acordeao',itens:[
  ['Spec com tecnologia','<b>Sinal.</b> “Usar Kafka com 3 partições” dentro da spec. <b>Consequência.</b> Trocar a stack obriga a reescrever requisitos; spec e plano viram um documento só.'],
  ['Spec-romance','<b>Sinal.</b> 30 páginas geradas pelo agente que ninguém leu inteiras. <b>Consequência.</b> A revisão vira carimbo, erros passam e o contexto inflado custa tokens e foco.'],
  ['Critério não verificável','<b>Sinal.</b> “O sistema deve ser rápido e amigável.” <b>Consequência.</b> Nenhum teste nasce disso; o review vira opinião.'],
  ['Tarefas gigantes','<b>Sinal.</b> “T001 Implementar a feature.” <b>Consequência.</b> O agente faz tudo de uma vez, alucina no meio e o diff fica impossível de revisar.'],
  ['Pular o clarify','<b>Sinal.</b> Planejar com ambiguidades abertas. <b>Consequência.</b> O agente escolhe por você, em silêncio; o erro aparece em produção.'],
  ['Hotfix sem spec','<b>Sinal.</b> Correção urgente direto no código. <b>Consequência.</b> Drift: a próxima feature lê a spec antiga e desfaz o hotfix.'],
  ['Waterfall disfarçado','<b>Sinal.</b> Especificar o sistema inteiro antes de qualquer código. <b>Consequência.</b> O feedback chega tarde. Especifique por feature, em fatias pequenas.'],
  ['Confiar na spec gerada','<b>Sinal.</b> Aceitar a spec.md do agente sem revisão. <b>Consequência.</b> O erro fica oficializado e se propaga para plano, tarefas e testes.']]}]},
 {tipo:'grupo',titulo:'Comparações e ferramentas',blocos:[
  {tipo:'tabela',titulo:'SDD fica um nível acima de TDD e BDD',head:['Abordagem','Artefato inicial','Nível','Pergunta que responde','Ponto fraco'],rows:[
   ['Vibe coding','Prompt','Conversa','Funciona?','Não escala; contexto se perde; nada para verificar'],
   ['TDD','Teste unitário','Unidade, ciclo curto','Este trecho faz o certo?','Não captura intenção de produto nem o porquê'],
   ['BDD','Cenários Given/When/Then','Comportamento','Se comporta como o negócio espera?','Cenários sem arquitetura nem plano'],
   ['SDD','Spec, plano e tarefas','Feature inteira','Construímos o que foi pedido, do jeito combinado?','Cerimônia e risco de drift']],nota:'Não substitui: a spec define a intenção; testes de TDD e cenários de BDD são como ela é verificada.'},
  {tipo:'tabela',titulo:'Ferramentas e onde ficam no espectro (estado em dez/2026)',head:['Ferramenta','Tipo','Artefatos','Nível'],rows:[
   ['GitHub Spec Kit','Toolkit open-source para dezenas de agentes (Copilot, Claude Code, Gemini CLI e outros); 1.0 em ago/2026, com extensões, presets, workflows e <code>/speckit.converge</code>','constitution, spec, plan, tasks','Spec-first, caminhando para anchored com o converge'],
   ['AWS Kiro','IDE (Code OSS), CLI, web e mobile; modo vibe ou spec; specs requirements-first, design-first e bugfix; agent hooks e steering','requirements (EARS), design, tasks','Spec-first, mirando anchored'],
   ['OpenSpec','Fluxo leve de propostas de mudança sobre specs existentes','change proposals e deltas de spec','Spec-anchored, bom para legado'],
   ['BMAD Method','Time de agentes com papéis (analista, PM, arquiteto, dev, QA)','PRD, arquitetura, histórias','Spec-first com papéis'],
   ['Tessl','Framework (spec como fonte, código gerado, “não edite”) e registro de specs, lançados em beta em 2025; confira o estado atual','spec como fonte','Aspira a spec-as-source'],
   ['Harness próprio','Agentes e skills no Claude Code','os que você definir','SDD adaptativo: rigor conforme o risco']]}]},
 {tipo:'grupo',titulo:'Banco de perguntas do lab anterior',blocos:[{tipo:'revelar',intro:'Responda antes de abrir.',itens:QZ.map(q=>({q:q[0],partes:[['Resposta.',q[1]],['Por quê.',q[2],'mid']]}))}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa do conhecimento',head:['Camada','Conceitos'],rows:[
  ['Base','Requisitos e histórias (o quê e o porquê) · Critérios de aceite e EARS · TDD e BDD · Arquitetura hexagonal (onde cada regra mora)'],
  ['Núcleo do SDD','Spec, plano e tarefas · Constituição · Clarify e analyze (gates baratos) · Níveis de rigor'],
  ['Avançado','Drift e governança (gates de PR, dono da spec) · SDD reverso em legado · Multiagente (orchestrator, implementers, reviewer) · SDD adaptativo'],
  ['Próximos estudos','Context engineering · Evals para agentes · Contract testing (OpenAPI, Pact) · Spec Kit 1.x numa feature real · Hooks de agentes']]},
 {tipo:'lista',titulo:'Referências',itens:['GitHub Spec Kit: documentação e histórico (github.github.com/spec-kit)','Birgitta Böckeler, “Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl” (martinfowler.com, 2025)','Kiro: “One year of Kiro” (kiro.dev/blog, jul/2026)','EARS: Mavin et al., “Easy Approach to Requirements Syntax” (2009)']}]
};

/* ---------- simuladores do lab anterior (Lab livre) ---------- */
window.TEMA.labExtra=function(box,{P,el,H}){
 const sel=new Set(['obj','rn','ears']);const out=el('div',{class:'stack'});
 const draw=ran=>{const sc=IT.filter(t=>sel.has(t[0])).reduce((a,t)=>a+t[2],0);const first=Math.round(15+sc*.8),rew=Math.round((100-sc)/16),specT=Math.round(8+sc*.25),tot=Math.round(specT+40+rew*30);
  out.replaceChildren(el('div',{class:'row'},el('span',{class:'chip '+(first<60?'fail':'ok')},'Acerto na 1ª passada: '+first+'%'),el('span',{class:'chip'},'Spec: '+specT+'k tok'),el('span',{class:'chip '+(rew>2?'fail':'')},'Retrabalho: '+rew+' ciclo(s)'),el('span',{class:'chip'},'Total: '+tot+'k tok')),
   ran?el('ul',null,IT.map(t=>H('li',null,sel.has(t[0])?'<span class="chip ok">ok</span> '+t[1]+': conforme a spec':'<span class="chip fail">falha</span> '+t[4]))):H('p','muted','Marque as seções e toque em “Rodar agente”.'),
   ran?H('p','muted',sc===100?'Escrever a spec custou mais tokens, mas o total caiu: quase sem retrabalho.':'Cada falha é um ciclo de review e correção que a spec teria evitado.'):null,
   el('details',null,el('summary',null,'Ver a spec.md gerada'),el('pre',null,'# spec.md\n\n'+(IT.filter(t=>sel.has(t[0])).map(t=>t[3]).join('\n\n')||'(vazia: só o prompt “faça a simulação de margem”)'))));
  if(ran)P.path(['intent','spec','plan','tasks','impl','code','pr'],first>=80?'ok':first>=60?'mid':'fail')};
 box.append(H('h3',null,'Escreva a spec e veja o agente reagir'),H('p','muted','Simulação didática: pesos e números são um modelo ilustrativo, não medição real.'),
  el('div',{class:'row'},IT.map(t=>el('button',{class:'seg'+(sel.has(t[0])?' on':''),on:{click:e=>{sel.has(t[0])?sel.delete(t[0]):sel.add(t[0]);e.currentTarget.classList.toggle('on');draw(false)}}},t[1]+' ('+t[2]+')'))),
  el('button',{class:'seg on',on:{click:()=>draw(true)}},'Rodar agente'),out);draw(false);
 let rig=1,mes=6;const dOut=el('div',{class:'stack'});
 const dr=()=>{const inSpec=i=>rig===2?true:rig===1?!(i===1||i===8):false;let bad=0;const rows=[];
  for(let i=0;i<mes;i++){const ok=inSpec(i);if(!ok)bad++;rows.push(H('li',null,`<span class="chip ${ok?'ok':'fail'}">mês ${i+1}</span> ${EV[i]}${ok?'':' — <b>não chegou à spec</b>'}`))}
  const pct=mes?Math.round(100*(mes-bad)/mes):100;
  const T=[`Em ${mes} meses, ${bad} mudanças nunca chegaram à spec. Um agente lendo a spec hoje reintroduziria regras antigas.`,`Só os hotfixes pularam a spec (${bad}). É o furo típico: correção urgente direto no código. Solução: gate no PR que exige spec atualizada ou registra a dívida.`,'Nenhum drift, porque ninguém edita código. O custo muda de lugar: regenerar precisa ser determinístico e a verificação, forte, e isso ainda é imaturo.'];
  dOut.replaceChildren(el('span',{class:'chip '+(pct<70?'fail':'ok')},'Spec confiável: '+pct+'%'),H('p',null,mes?T[rig]:'Mês 0: spec e código nascem alinhados em qualquer nível.'),el('ul',null,rows))};
 const rng=el('input',{type:'range',min:0,max:12,value:6,'aria-label':'Mês',style:'width:100%',on:{input:e=>{mes=+e.target.value;lbl.textContent='Mês '+mes;dr()}}});const lbl=H('p','kicker','Mês 6');
 box.append(H('h3',null,'Laboratório de drift: 12 meses depois'),H('p','muted','Cada mês chega uma mudança no código. Veja quanto a spec continua dizendo a verdade.'),
  el('div',{class:'row'},NIV.map((n,i)=>el('button',{class:'seg'+(i===1?' on':''),on:{click:e=>{rig=i;e.currentTarget.parentNode.querySelectorAll('button').forEach(x=>x.classList.remove('on'));e.currentTarget.classList.add('on');dr()}}},n))),lbl,rng,dOut);dr();
 const SZ=['1 arquivo','poucos arquivos','uma feature','vários módulos','sistema inteiro'],RK=['descartável','baixo','médio','alto','regulado'];let a=2,b=3;const fOut=el('div',{class:'stack'});
 const fit=()=>{const k=a+b<=2?0:a+b<=5?1:2;fOut.replaceChildren(el('div',{class:'row'},['Direto no prompt','Spec leve','SDD completo'].map((n,i)=>el('span',{class:'chip '+(i===k?'ok':'')},n))),H('p',null,['A cerimônia custaria mais que o código. Um prompt bem escrito resolve.','Spec leve: objetivo, critérios de aceite e fora de escopo num arquivo. O bastante para o agente não adivinhar e o review ter gabarito.','Retrabalho caro e erro perigoso: spec, clarify, plan, tasks, analyze e gates.'][k]))};
 const sl=(arr,v,f)=>{const l=H('p','kicker',arr[v]);return [l,el('input',{type:'range',min:0,max:4,value:v,style:'width:100%',on:{input:e=>{f(+e.target.value);l.textContent=arr[+e.target.value];fit()}}})]};
 box.append(H('h3',null,'Quanto de spec essa mudança merece?'),H('p','muted','Tamanho e alcance:'),...sl(SZ,a,v=>a=v),H('p','muted','Risco de negócio:'),...sl(RK,b,v=>b=v),fOut);fit()};
})();
