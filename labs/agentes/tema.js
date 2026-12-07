/* Tema: Agentes e multiagente — arquivo de conteúdo (o motor não muda). Migra "Engenharia com Agentes" e "Arquitetura com LLM". */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const backlog=P=>(P.s.q||[]).reduce((a,x)=>a+x.length,0);
const tpm=P=>{const m=P.c.merged||0;return m?Math.round((P.c.tok||0)/m):0};

/* ---------- simulação do palco ---------- */
const TR=['sA','sB','sC'];
function demanda(P){const c=P.cfg,s=P.s;const det=P.rand()*100<c.determ;const script=det&&c.workflow;
 let pErr=0;if(!script){pErr=(c.contexto?.04:.3)+Math.max(0,c.ctxTam-60)/500+(c.ctxTam<20?.15:0)+(det?.08:0);if(c.memoria)pErr*=Math.max(.15,1-.15*s.licoes)}
 const conflito=!script&&!c.fronteiras&&c.trilhas>=2&&P.rand()<.3;
 const job={bug:P.rand()<pErr,conflito,script,det,tok:script?0:c.ctxTam*(c.contexto?1:1.5)};const i=Math.floor(P.rand()*c.trilhas);
 P.send('dem','orq','ok',()=>{if(script){P.send('orq',TR[i],'ok',()=>s.q[i].push(job));return}
  P.send('orq','ctx',c.contexto?'ok':'mid',()=>P.send('ctx','orq',c.contexto?'ok':'mid',()=>P.send('orq',TR[i],'ok',()=>s.q[i].push(job))))})}
function trabalha(P,i){const s=P.s,job=s.q[i].shift();if(!job)return;
 P.send(TR[i],'integ',job.bug?'mid':'ok',()=>{
  if(job.conflito){if(P.cfg.integracao){P.count('conf');P.flash('integ','mid');P.log('conflito',{pego:true});job.conflito=false;P.send('integ',TR[i],'fail',()=>s.q[i].unshift(job),{ring:true});return}
   job.oculto=true}
  P.send('integ','rev','ok',()=>s.fila.push(Object.assign(job,{i})))})}
function revisa(P){const c=P.cfg,s=P.s,job=s.fila.shift();if(!job)return;
 let det=c.tdd?.9:.5;if(s.fila.length>6)det*=.5;
 if(job.bug&&P.rand()<det){P.count('retrab');s.seq=0;P.log('rejeitado');if(c.memoria){s.licoes++;P.flash('mem','on')}job.bug=false;P.path(['rev','integ',TR[job.i]],'fail',()=>s.q[job.i].unshift(job));return}
 const ruim=job.bug||job.oculto;if(!job.script)s.seq++;
 P.send('rev','main',ruim?'fail':'ok',()=>{P.count('tok',job.tok);P.count('merged');P.win('main',ruim?'fail':'ok');if(ruim){P.count('bugMain');P.flash('main','alert');P.log('bug-na-main',{conflito:!!job.oculto})}else P.log('merge')})}

const palco={
 nodes:[
  {id:'dem',label:'Demanda',x:.1,y:.16},{id:'orq',label:'Orquestr.',x:.36,y:.16},{id:'ctx',label:'Contexto',x:.62,y:.16},{id:'mem',label:'Memória',x:.88,y:.16},
  {id:'sA',label:'Trilha A',x:.1,y:.5},{id:'sB',label:'Trilha B',x:.36,y:.5},{id:'sC',label:'Trilha C',x:.62,y:.5},{id:'rev',label:'Revisão',x:.88,y:.5},
  {id:'integ',label:'Integração',x:.62,y:.84},{id:'main',label:'main',x:.88,y:.84}],
 edges:[{from:'dem',to:'orq'},{from:'orq',to:'ctx'},{from:'ctx',to:'mem',dash:true,show:c=>c.memoria},
  {from:'orq',to:'sA'},{from:'orq',to:'sB',show:c=>c.trilhas>=2},{from:'orq',to:'sC',show:c=>c.trilhas>=3},
  {from:'sA',to:'integ'},{from:'sB',to:'integ',show:c=>c.trilhas>=2},{from:'sC',to:'integ',show:c=>c.trilhas>=3},
  {from:'integ',to:'rev'},{from:'rev',to:'main'}],
 defaults:{demandas:6,trilhas:2,revisao:10,ctxTam:50,determ:20,contexto:true,memoria:true,fronteiras:true,integracao:true,tdd:true,workflow:true},
 controls:[
  {type:'range',key:'demandas',label:'Demandas por minuto',min:0,max:12},
  {type:'range',key:'trilhas',label:'Subagentes (trilhas) ativos',min:1,max:3},
  {type:'range',key:'revisao',label:'Revisões humanas por minuto',min:1,max:12},
  {type:'range',key:'ctxTam',label:'Contexto carregado por tarefa',min:10,max:200,step:10,fmt:v=>v+'k tokens'},
  {type:'range',key:'determ',label:'Tarefas determinísticas',min:0,max:80,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'contexto',label:'AGENTS.md + CONTEXT.md'},
  {type:'toggle',key:'memoria',label:'LEARNINGS (memória)'},
  {type:'toggle',key:'fronteiras',label:'Fronteiras por trilha'},
  {type:'toggle',key:'integracao',label:'Branch de integração'},
  {type:'toggle',key:'tdd',label:'TDD + definição de pronto'},
  {type:'toggle',key:'workflow',label:'Determinístico vai para',onTxt:'script/código',offTxt:'agente'}],
 presets:[
  {label:'Harness saudável',cfg:{}},
  {label:'Derrubar o contexto',cfg:{contexto:false,memoria:false}},
  {label:'Sem fronteiras nem integração',cfg:{trilhas:3,fronteiras:false,integracao:false}},
  {label:'Revisor afogado',cfg:{trilhas:3,demandas:10,revisao:3}},
  {label:'Contexto gigante',cfg:{ctxTam:200}},
  {label:'Agente para tudo',cfg:{determ:60,workflow:false}}],
 counters:[
  {key:'merged',label:'Na main'},
  {key:'filaC',label:'Fila de revisão',get:P=>String((P.s.fila||[]).length)+' · backlog '+backlog(P),dep:['merged','retrab'],tone:'mid'},
  {key:'bugMain',label:'Bugs na main',tone:'fail'},
  {key:'conf',label:'Conflitos pegos',tone:'mid'},
  {key:'retrab',label:'Retrabalho',tone:'mid'},
  {key:'tokC',label:'Tokens por entrega',get:P=>P.c.merged?tpm(P)+'k':'—',dep:['merged','tok']}],
 windows:[{key:'main',label:'Últimos merges',size:10}],
 legend:[['ok','entrega correta'],['mid','retrabalho, conflito pego ou contexto fraco'],['fail','bug na main ou rejeição'],['mute','—']],
 configNome:'AGENTS.md + harness (simulação)',
 init(P){return {q:[[],[],[]],fila:[],licoes:0,seq:0,filaMax:0}},
 tick(P){const c=P.cfg,s=P.s;if(c.demandas>0)P.every('dem',12/c.demandas,()=>demanda(P));
  for(let i=0;i<3;i++){if(i<c.trilhas)P.every('w'+i,4,()=>trabalha(P,i));else if(s.q[i].length){const j=s.q[i].shift();s.q[0].push(j)}}
  P.every('rev',60/c.revisao/5,()=>revisa(P));if(s.fila.length>s.filaMax)s.filaMax=s.fila.length},
 paint(P){const c=P.cfg,s=P.s;
  P.node('dem',{st:c.demandas?'on':'off',sub:c.demandas+'/min'});
  P.node('orq',{st:'on',sub:c.determ+'% determ.'});
  P.node('ctx',{st:!c.contexto?'alert':c.ctxTam>100||c.ctxTam<20?'mid':'on',sub:c.contexto?c.ctxTam+'k tokens':'sem AGENTS.md'});
  P.node('mem',{st:c.memoria?'on':'off',sub:c.memoria?s.licoes+' lições':'desligada'});
  TR.forEach((id,i)=>P.node(id,{st:i<c.trilhas?(s.q[i].length>4?'alert':s.q[i].length?'mid':'on'):'off',sub:i<c.trilhas?s.q[i].length+' na fila':'parada'}));
  P.node('integ',{st:c.integracao?'on':'off',sub:c.integracao?'verify completo':'sem branch'});
  P.node('rev',{st:s.fila.length>6?'alert':s.fila.length>3?'mid':'on',sub:s.fila.length+' PRs · '+c.revisao+'/min'});
  P.node('main',{st:(P.c.bugMain||0)?'alert':'on',sub:(P.c.merged||0)+' merges'})},
 configText(c){return [
  '# AGENTS.md (trecho) + harness — simulação didática',
  'contexto:',
  '  agents_md: '+c.contexto+'          # princípios, stack, comandos, limites',
  '  carregar_por_tarefa: '+c.ctxTam+'k     # só o que a trilha precisa',
  '  learnings: '+c.memoria+'           # data · contexto · lição · como aplicar',
  'orquestracao:',
  '  subagentes_ativos: '+c.trilhas+'      # limite = capacidade de revisão',
  '  deterministico: '+(c.workflow?'script   # LLM não decide, código decide':'agente'),
  'fronteiras:',
  '  pacotes_por_trilha: '+c.fronteiras,
  '  config_por_trilha: '+c.fronteiras+'   # config/<trilha>.yml + spring.config.import',
  'portoes:',
  '  branch_integracao: '+c.integracao+'   # ./mvnw verify com tudo junto',
  '  tdd_definicao_de_pronto: '+c.tdd,
  '  revisao_humana_por_min: '+c.revisao,
  '# o que chega (simulação)',
  'demandas_por_min: '+c.demandas,
  'tarefas_deterministicas: '+c.determ+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[],m=P.c.merged||0;
  t.push(`<b>${m}</b> entrega(s) na main, <b>${P.c.bugMain||0}</b> com bug. Fila de revisão: <b>${s.fila.length}</b> PR(s); backlog nas trilhas: <b>${backlog(P)}</b>.`);
  if(s.fila.length>6)t.push('A revisão virou gargalo: com pressa, o revisor deixa passar metade dos bugs.');
  if(backlog(P)>5)t.push(`Poucas trilhas para ${c.demandas} demandas/min: o trabalho espera nas filas.`);
  if(!c.contexto)t.push('Sem AGENTS.md, cada subagente inventa API e convenção: o retrabalho sobe.');
  if(c.ctxTam>100)t.push(`Carregar ${c.ctxTam}k tokens por tarefa piora a atenção do modelo e o custo.`);
  if(P.c.conf)t.push(`A branch de integração pegou <b>${P.c.conf}</b> conflito(s) semântico(s) que o git não acusa.`);
  if(c.memoria&&s.licoes)t.push(`O LEARNINGS já tem <b>${s.licoes}</b> lição(ões): o mesmo erro fica mais raro.`);
  if(m)t.push(`Custo médio: <b>${tpm(P)}k</b> tokens por entrega${c.workflow?'':' (tarefas determinísticas também passam por agente)'}.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONCEPTS=[
 ['Loop do agente','AGENTE','Agente = LLM usando tools num laço, guiado pelo próprio resultado: pensa → age (tool) → observa → repete até a meta ou um limite.','A diferença para um workflow é quem decide o próximo passo: no workflow, o seu código; no agente, o modelo. Isso compra flexibilidade e paga com custo, latência e imprevisibilidade. Todo loop precisa de critério de parada, teto de passos e verificação (testes, build).','Um estagiário com acesso ao terminal: rápido, mas precisa de checklist e de alguém conferindo.','Implementer recebe “adicionar endpoint de simulação”: lê o código, escreve teste, roda, corrige, roda verify.','Tarefas abertas, de caminho imprevisível, onde dá para verificar o resultado.'],
 ['Workflow × agente','AGENTE','Workflows encadeiam chamadas de LLM por caminhos definidos em código; agentes decidem o caminho.','Padrões de workflow (Anthropic, “Building effective agents”): prompt chaining, routing, parallelization, orchestrator-workers e evaluator-optimizer. Comece pelo mais simples que resolve; agente só quando o caminho não dá para prever.','Linha de montagem × oficina de um artesão.','Classificar a pergunta e mandar para RAG ou para tool é routing, não agente.','Sempre que der para desenhar o fluxo antes.'],
 ['Orquestrador e subagentes','MULTIAGENTE','Um agente principal quebra a tarefa e delega partes a subagentes com contexto próprio e limpo.','Ganhos: paralelismo e contexto isolado (cada subagente lê só o que precisa e devolve um resumo). Custos: muito mais tokens (a Anthropic relatou ~4× de um chat para um agente e ~15× para o seu sistema multiagente de pesquisa), coordenação e conflitos. Funciona melhor em trabalho paralelizável e de leitura; pior quando todos mexem no mesmo estado.','Chefe de obra com equipes por cômodo.','Orchestrator manda Trilha A (LLM), B (motor) e D (BCB) em paralelo; cada uma em sua branch e worktree.','Frentes independentes no grafo de dependências.'],
 ['Harness','MULTIAGENTE','Tudo em volta do modelo que faz o agente trabalhar bem: instruções, tools, permissões, hooks, memória, testes e portões.','O modelo é o motor; o harness é o carro. No projeto: AGENTS.md curto, CONTEXT.md, LEARNINGS.md, docs/ai/work/&lt;fase&gt;/ com spec, plano, tarefas e resumo; papéis Product, Planner, Orchestrator, Implementer e Reviewer (exemplo de harness pessoal); CI sem LLM; revisão humana.','Cozinha profissional: a receita importa, mas a mise en place decide o serviço.','Hook que bloqueia commit sem <code>./mvnw verify</code> verde.','Antes do primeiro agente tocar o código.'],
 ['Context engineering','CONTEXTO','Escrever e selecionar o que o agente precisa saber para decidir bem sem perguntar a cada passo.','Princípios inegociáveis (LLM não decide, só fontes públicas), stack e versões, onde cada coisa fica, como rodar testes, o que não fazer. Curto no arquivo principal, detalhado em documentos ligados e carregados sob demanda. Contexto demais também atrapalha: atenção dilui e o custo sobe.','O manual de um estagiário muito rápido que esquece tudo a cada dia.','AGENTS.md com 60 linhas + links para ADRs, em vez de 2.000 linhas coladas no prompt.','Sempre.'],
 ['Memória de lições (LEARNINGS)','CONTEXTO','Registro curto de erros reais e de como evitá-los.','Formato fixo: data · contexto · lição · como aplicar. Exemplos do projeto: versão GA do Spring AI no Maven Central, retry escondido do Spring AI, YAML duplicado no merge, confiança mínima × máxima. Agentes leem antes de mudar regra de negócio. Merge por união via <code>.gitattributes</code>.','O caderno de erros do concurseiro.','“2026-10-02 · merge onda 1 · chave assistente: duplicada · usar config/&lt;trilha&gt;.yml”.','Toda vez que um erro custou tempo.'],
 ['Paralelismo por grafo de dependências','MULTIAGENTE','Executar em paralelo o que não depende entre si.','O motor (F4) não depende do LLM; os adapters do BCB não dependem do chat; o conteúdo não tem código. Ligar BCB como tool (F6b) é que precisa da F1. Ondas = camadas do grafo. Limite: a capacidade de revisão (no projeto, no máximo 3 trilhas com código ativas).','Obras que podem acontecer juntas porque não usam a mesma parede.','Onda 1: A, B, C e D juntas; Onda 2: F2, F4b, F6b.','Projetos com várias frentes.'],
 ['Fronteiras, donos e conflitos semânticos','MULTIAGENTE','Cada trilha mexe só no que é dela; merges que o git aceita podem quebrar o sistema.','Pacotes por trilha criados vazios na Onda 0; tipos compartilhados nascem na trilha dona (Persona é da B); mudança de dependência em PR próprio. Duas trilhas criaram a raiz <code>assistente:</code> no <code>application.yml</code>: sem conflito textual, YAML com chave duplicada, Spring não sobe. Só a branch de integração com o build completo pegou.','Apartamentos vizinhos em obra: cada um no seu; o síndico cuida da área comum.','<code>config/llm.yml</code> e <code>config/bcb.yml</code> importados por <code>spring.config.import</code>.','Mais de um agente ou pessoa ao mesmo tempo.'],
 ['TDD, definição de pronto e verificar em vez de lembrar','HARNESS','Teste antes; fase só termina com testes verdes, resumo e revisão. Versões e APIs se confirmam na fonte.','Agentes tendem a declarar sucesso cedo. Critérios explícitos e “nunca desabilite teste para passar” mantêm a barra. O Initializr indicava um milestone quando já havia GA; endpoints do BCB foram confirmados em <code>endpoints.md</code>. O script de build silencioso mostrava “testes executados: 0” em multi-módulo: conte pelos relatórios do surefire.','Pedreiro que só sai com o prumo conferido.','Pronto = testes WireMock verdes + perguntas fora de escopo com <code>foraDeEscopo: true</code>.','Sempre com agentes.'],
 ['Quando NÃO usar agente','ARQUITETURA','Se o caminho é conhecido ou a resposta precisa ser exata, use código ou workflow.','Regra do projeto (ADR 0002): o LLM interpreta, extrai e explica; elegibilidade, margem, parcela e CET são código Java com trace. Mesmo com temperatura 0 a saída muda entre versões, quantizações e hardware. Agente para tarefa determinística paga tokens para errar o que um script faz certo.','Calculadora × especialista: a conta vai para a calculadora.','Margem = benefício × 35%, arredondado para baixo, em <code>BigDecimal</code>; nunca o modelo.','Dinheiro, regra regulatória, auditoria, decisão sobre uma pessoa, tarefas repetitivas de formato fixo.'],
 ['Arquitetura hexagonal com LLM','ARQUITETURA','O LLM fica atrás de uma porta, como qualquer dependência externa.','Portas de entrada (<code>ResponderPerguntaUseCase</code>) e de saída (<code>LanguageModelPort</code>). Tipos do Spring AI só no adapter. Use cases como <code>@Bean</code> no bootstrap para <code>application</code> ficar Java puro. ArchUnit falha o build se <code>domain</code> importar Spring. Tools, RAG e MCP viram novos adapters.','A tomada da parede: a usina pode mudar, o plugue não.','<code>ResponderPerguntaService</code> chama <code>languageModel.responder(pergunta, trechos)</code>; em teste é um mock.','Sempre que a dependência é instável, cara ou trocável. LLM é as três.'],
 ['ADR e fitness functions','ARQUITETURA','ADR registra contexto, decisão e consequências; ArchUnit testa a arquitetura.','ADRs do projeto: 0001 hexagonal multimódulo, 0002 LLM não decide, 0003 local-first (papéis chat, embedding e juiz configurados separadamente), 0004 versões. Agentes leem os ADRs antes de mudar algo; <code>ArquiteturaTest</code> roda em cada PR.','A ata da obra guardada junto da planta, e um fiscal automático.','<code>docs/adr/0002-llm-nao-decide.md</code>.','Toda decisão difícil de reverter.']];

const fl=(rows,foco)=>rows.map((r,i)=>({t:r[2],d:'<b>'+r[0]+' → '+r[1]+'</b><br>'+r[3],code:r[4],foco:foco[i]&&foco[i][0],caminho:foco[i]&&foco[i][1],tipo:foco[i]&&foco[i][2]}));

window.TEMA={
id:'agentes',titulo:'Agentes e multiagente',curto:'Agentes',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring, já usou agentes de código). Exemplos do projeto pessoal Assistente Consignado (normas públicas); harness e papéis são exemplos, não de empresa. Números de custo de multiagente: relatos públicos da Anthropic, estado em dez/2026.',
palco,
inicio:{titulo:'Agentes multiplicam capacidade. O gargalo vira contexto e revisão.',
 lead:'Um agente é um LLM usando tools num laço até cumprir uma meta. Vários agentes (orquestrador + subagentes) trabalham em paralelo. Funciona quando o harness em volta é bom: contexto escrito, fronteiras claras, testes como portão, memória de lições e um humano revisando. E quando você sabe a hora de não usar agente nenhum.',
 pontos:[['Por que existe','Nove fases em sequência levariam muito tempo. Poucas dependências são reais: motor, BCB e conteúdo não dependem do chat.'],
  ['Que problema resolve','Velocidade com qualidade. Sem harness, agentes repetem erros, inventam APIs, mexem em arquivos de outras trilhas e geram merges que quebram em silêncio.'],
  ['Onde se usa','Features grandes, migrações e refatorações em paralelo, pesquisa, protótipos. E, dentro do produto, assistentes que precisam encadear tools.'],
  ['A regra de ouro','O LLM interpreta, extrai e explica. Código determinístico decide e calcula. Caminho conhecido → workflow ou código.']]},
labIntro:'Mexa nos controles. O AGENTS.md e o harness mudam junto. Abaixo, os dois simuladores dos labs antigos: o planejador de ondas com o merge que não conflitou, e “quem decide: LLM ou motor?”.',

context:[
 {titulo:'Um agente, sem contexto',cfg:{trilhas:1,contexto:false,memoria:false,tdd:false,ctxTam:30},
  texto:'Um agente sozinho, sem AGENTS.md nem testes como portão. Ele inventa APIs, declara “pronto” cedo e o revisor deixa passar metade dos bugs.',olhe:'tokens violeta saindo do Contexto e vermelhos chegando à main.',foco:['ctx','sA']},
 {titulo:'Escreve o AGENTS.md e liga TDD',cfg:{trilhas:1,contexto:true,memoria:false,tdd:true},
  texto:'Princípios, stack, comandos e limites, curtos e verificáveis. Teste antes e definição de pronto. Os erros caem e os que sobram a revisão pega.',olhe:'a janela de merges ficando azul, mas a fila na Trilha A crescendo.',foco:['ctx','sA']},
 {titulo:'Três trilhas em paralelo, sem fronteiras',cfg:{trilhas:3,fronteiras:false,integracao:false},
  texto:'Paralelizar resolve a fila. Mas as trilhas mexem nos mesmos arquivos: o git aceita o merge e a aplicação não sobe (a chave assistente: duplicada).',olhe:'bugs na main sem nenhum conflito no git.',foco:['sA','sB','sC','main']},
 {titulo:'Fronteiras + branch de integração',cfg:{trilhas:3,fronteiras:false,integracao:true},
  texto:'A branch de integração roda o build completo e pega o conflito semântico antes da main. Com fronteiras (pacotes e config por trilha), o conflito nem nasce.',olhe:'conflitos pegos voltando às trilhas (anel vermelho). Ligue “Fronteiras” no Lab para zerá-los.',foco:['integ']},
 {titulo:'O revisor afoga',cfg:{trilhas:3,demandas:10,revisao:3},
  texto:'Você é o único revisor. Três trilhas produzindo mais do que você revisa: a fila cresce, a revisão vira carimbo e bug passa. Dimensione as trilhas pela revisão.',olhe:'a Revisão ficando vermelha e a fila subindo.',foco:['rev']},
 {titulo:'Agente para o que é script',cfg:{determ:60,workflow:false},
  texto:'Renomear, formatar, calcular margem: caminho conhecido. Mandar para agente gasta tokens e erra o que código faz certo. Workflow e código primeiro; agente quando o caminho não dá para prever.',olhe:'o custo em tokens por entrega subindo.',foco:['orq']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Essência','<p>Agentes de código multiplicam a capacidade, mas <b>o gargalo vira contexto e revisão</b>. Memória escrita, fronteiras claras entre trilhas e testes como portão é o que transforma vários agentes em um time.</p><p><b>O LLM interpreta, extrai e explica. Código determinístico decide e calcula.</b> A arquitetura hexagonal deixa o modelo atrás de uma porta.</p>'],
  ['Como o projeto foi construído','<p>Agentes de código (Claude Code) implementaram fases inteiras em branches separadas, guiados por arquivos de contexto, com TDD, resumo de fase e revisão humana antes do merge. 5 trilhas: A LLM, B Motor, C Conteúdo, D Integrações, E Qualidade, executadas em ondas pelo grafo de dependências.</p><p class="muted">12 branches remotas; Onda 1 integrada; Onda 2 com F2, F4b e F6b. Nada mergeado na main ainda.</p>'],
  ['Componentes do harness','<ul><li><b>CLAUDE.md / AGENTS.md</b>: regras para qualquer agente.</li><li><b>Memória</b>: <code>docs/ai/CONTEXT.md</code> (mapa), <code>LEARNINGS.md</code>, <code>docs/ai/work/&lt;fase&gt;/resumo.md</code>.</li><li><b>ADRs</b> 0001 a 0004.</li><li><b>Convenção anti-conflito</b>: pacotes por trilha; uma <code>@Configuration</code> e um <code>config/&lt;trilha&gt;.yml</code> por trilha; pom raiz só muda na Onda 0.</li><li><b>Branch de integração</b>: <code>integracao/onda-1</code> junta e roda <code>verify</code>.</li><li><b>Revisão humana</b>: um revisor, no máximo 3 trilhas com código ativas.</li></ul>'],
  ['Componentes da arquitetura com LLM','<ul><li><b>domain</b>: Java puro, modelo e portas de saída (<code>LanguageModelPort</code>, <code>BuscaDeTrechos</code>, <code>TaxasDeJurosPort</code>).</li><li><b>application</b>: use cases em Java puro; orquestram portas, guardrails e retries.</li><li><b>adapters in</b>: REST, batch de ingestão, futuro MCP.</li><li><b>adapters out</b>: Ollama (Spring AI), PgVector, BCB. Só aqui aparecem tipos do Spring AI.</li><li><b>bootstrap</b>: <code>@SpringBootApplication</code>, <code>@Configuration</code> por trilha, <code>config/*.yml</code>, <code>prompts/*.st</code>.</li><li><b>ArchUnit</b> e <b>ADRs</b>.</li></ul>'],
  ['Trilha de 30 min por dia (6 dias)','<ol><li>Contexto + conceitos “loop” e “workflow × agente”.</li><li>Passos: ciclo de uma fase.</li><li>Passos: uma pergunta atravessando as camadas.</li><li>Lab: ondas, merge e “quem decide”.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',intro:'AGENTE e MULTIAGENTE = mecânica; CONTEXTO e HARNESS = o que faz funcionar; ARQUITETURA = onde o LLM entra e onde não entra.',
  itens:CONCEPTS.map(c=>[c[0]+' <span class="chip '+(c[1]==='ARQUITETURA'?'fail':c[1]==='AGENTE'||c[1]==='MULTIAGENTE'?'ok':'mid')+'">'+c[1]+'</span>',`<p><b>Definição.</b> ${c[2]}</p><p class="muted">${c[3]}</p><p><b>Analogia.</b> ${c[4]}</p><p><b>Exemplo.</b> ${c[5]}</p><p class="muted"><b>Quando usar.</b> ${c[6]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Paralelizar × apressar','Paralelizar é rodar o que é independente; não é pular revisão nem integração.'],
  ['CLAUDE.md × documentação do produto','CLAUDE.md orienta quem escreve o código; a documentação explica o sistema a quem usa.'],
  ['Agente × workflow','No workflow o código decide o próximo passo; no agente, o modelo.'],
  ['Hexagonal × camadas tradicionais','Na hexagonal, o serviço depende de uma interface que ele mesmo define, e a infraestrutura implementa.'],
  ['Temperatura 0 × determinismo','Temperatura 0 reduz a variação, mas não garante reprodutibilidade entre versões, quantizações e hardware.'],
  ['Explicar × decidir','Explicar é traduzir um resultado já calculado. O LLM pode o primeiro, nunca o segundo.'],
  ['Memória × contexto','Contexto é o que está na janela agora; memória é o que persiste entre sessões (arquivos) e é carregado quando importa.']]}],

passosCfg:{},
passos:[
 {titulo:'Ciclo de uma fase',intro:'Uma fase feita por um subagente, do contexto ao merge.',passos:fl([
  ['Orquestrador','Contexto','Ler o contexto','CLAUDE.md, AGENTS.md, CONTEXT.md, LEARNINGS.md, ADRs e o roadmap.','# AGENTS.md (trecho)\n- LLM não decide: elegibilidade, margem e parcela são código com trace.\n- Só fontes públicas. Não invente endpoints, parâmetros ou versões: confirme.\n- Rode ./mvnw verify antes de concluir. Nunca desabilite teste.\n- Mexa só nos pacotes da sua trilha; config em config/<trilha>.yml.'],
  ['Orquestrador','Trilha','Plano curto e delegação','O que entra, o que não entra, critério de pronto. O subagente recebe só o contexto da trilha.'],
  ['Trilha','Testes','Testes primeiro','Começando pelo domínio; WireMock no lugar de LLM e APIs.'],
  ['Trilha','Código','Implementação','Só nos pacotes da trilha; config em <code>config/&lt;trilha&gt;.yml</code>.'],
  ['Trilha','Integração','Build completo','<code>./mvnw verify</code> com ArchUnit. Nenhum LLM no CI. Junta com as outras trilhas da onda e roda de novo: pega conflitos semânticos.','~ spring:\n~   config:\n~     import: classpath:config/llm.yml, classpath:config/bcb.yml'],
  ['Trilha','Memória','Resumo e lição','<code>docs/ai/work/&lt;fase&gt;/resumo.md</code>: feito, decisões, conceitos de IA, testes, limites. Lição nova vai para LEARNINGS.','+ 2026-10-02 · merge onda 1 · raiz assistente: duplicada no application.yml\n+   lição: git não acusa; YAML quebra · como aplicar: config/<trilha>.yml'],
  ['Integração','Revisão','Revisão humana','Você revisa o PR. Correções viram commits <code>fix(...)</code>.'],
  ['Revisão','main','Merge','Com CI verde e revisão. No projeto, ainda pendente para todas as fases.']],
  [[['orq','ctx'],['orq','ctx']],[['orq','sA'],['orq','sA']],[['sA']],[['sA']],[['integ'],['sA','integ']],[['mem'],['ctx','mem'],'mid'],[['rev'],['integ','rev']],[['main'],['rev','main']]])},
 {titulo:'Uma pergunta nas camadas',intro:'<code>POST /perguntas</code> do HTTP à resposta: onde o LLM entra e onde não entra.',passos:fl([
  ['Cliente','Controller','Chega a requisição','Valida o DTO (vazio ou > 1.000 caracteres = 400) e converte para <code>Pergunta</code>.','POST /perguntas\n{ "pergunta": "Qual o prazo máximo do consignado INSS?" }'],
  ['Controller','Use case','O use case assume','Java puro: orquestração, retry de saída inválida, guardrails. Não sabe que existe HTTP nem Ollama.'],
  ['Use case','Porta','Chamada pela porta','Interface do domínio. Em teste, um mock: sem rede, sem custo.','Resposta responder(Pergunta pergunta, List<Trecho> trechos)'],
  ['Porta','Adapter Ollama','O adapter traduz','Só aqui entram <code>ChatClient</code>, prompt <code>responder-pergunta-v3.st</code>, <code>BeanOutputConverter</code>. Formato inválido → <code>RespostaInvalidaDoModeloException</code>.'],
  ['Adapter','Modelo','O modelo gera','qwen3:8b local, <code>format: json</code>, <code>think: false</code>, temperatura baixa. A única etapa probabilística.','{"resposta":"O prazo máximo é de 108 parcelas...","confianca":"MEDIA","foraDeEscopo":false,"trechosUsados":[2]}'],
  ['Adapter','Use case','Volta como tipo de domínio','O JSON vira <code>Resposta</code>; fontes vêm dos metadados dos trechos, não do texto do modelo.'],
  ['Use case','Guardrails','Guardrails conferem','Recomendação personalizada, afirmação de elegibilidade ou número sem origem → recusa padrão. Falhas viram <code>ProblemDetail</code>: 502 saída inválida, 503 modelo indisponível.']],
  [[['dem'],['dem','orq']],[['orq']],[['orq','ctx'],['orq','ctx']],[['sA'],['orq','sA']],[['sA']],[['integ'],['sA','integ']],[['rev'],['integ','rev'],'mid']])}],

cenarios:[
 Q('Um agente sozinho, <b>sem AGENTS.md</b> e sem TDD. O que chega à main?',['Nada: ele é cuidadoso','Bugs: inventa API e declara pronto cedo; o revisor deixa passar parte','Só atrasos','Conflitos de git'],1,
  'Sem contexto, o agente repete erros e inventa; sem TDD, a revisão vira a única barreira e pega só metade.',
  {titulo:'Sem contexto',situacao:'1 trilha, sem AGENTS.md, sem TDD.',skill:'contexto',setup:{trilhas:1,contexto:false,memoria:false,tdd:false,demandas:6},rotulo:'sem contexto',
   ate:P=>(P.c.bugMain||0)>=2,tempo:20,resultado:P=>`${P.c.bugMain||0} bug(s) na main em ${P.c.merged||0} entregas; ${P.c.retrab||0} retrabalho(s).`,
   erros:['Achar que um modelo melhor dispensa contexto.','Colar o repositório inteiro no prompt como “contexto”.']}),
 Q('Contexto ligado, mas cada tarefa carrega <b>200k tokens</b>. O que acontece?',['Melhora: mais é melhor','Retrabalho sobe e o custo por entrega dispara','Nada muda','O agente para'],1,
  'Contexto demais dilui a atenção e encarece. Curto no principal, detalhe ligado e carregado sob demanda.',
  {titulo:'Contexto gigante',situacao:'AGENTS.md ligado, 200k tokens por tarefa.',skill:'contexto',antes:{ctxTam:50},setup:{ctxTam:200,demandas:8},rotulo:'200k por tarefa',
   ate:P=>(P.c.merged||0)>=8,tempo:20,resultado:P=>`${P.c.retrab||0} retrabalho(s) em ${P.c.merged||0} entregas; ${tpm(P)}k tokens por entrega.`,
   erros:['Achar que janela grande = atenção uniforme.','Esquecer que tokens de entrada também custam.']}),
 Q('Três trilhas, <b>sem fronteiras</b> e <b>sem branch de integração</b>. O git acusa conflito?',['Sim, sempre','Não: o merge passa e a aplicação quebra na main','Só no pom','O agente resolve sozinho'],1,
  'Conflito semântico: duas trilhas criaram a raiz <code>assistente:</code>; o git aceitou e o Spring não subiu.',
  {titulo:'Sem fronteiras nem integração',situacao:'3 trilhas mexendo nos mesmos arquivos; merge direto.',skill:'harness',setup:{trilhas:3,fronteiras:false,integracao:false,demandas:8},rotulo:'merge direto',
   ate:P=>(P.c.bugMain||0)>=2,tempo:20,resultado:P=>`${P.c.bugMain||0} bug(s) na main, ${P.c.conf||0} conflito(s) pegos.`,
   erros:['Confiar no “merge sem conflito”.','Revisar cada PR isolado e nunca o conjunto.']}),
 Q('Mesmas três trilhas sem fronteiras, agora <b>com branch de integração</b>. O que muda?',['Nada','Os conflitos são pegos antes da main e voltam à trilha','Os conflitos somem','O build fica mais rápido'],1,
  'O build completo com tudo junto pega o que o git não vê. Fronteiras evitam que o conflito nasça.',
  {titulo:'Com integração',situacao:'3 trilhas sem fronteiras, com branch de integração.',skill:'harness',antes:{trilhas:3,fronteiras:false,integracao:false},setup:{trilhas:3,fronteiras:false,integracao:true,demandas:8},rotulo:'integração ligada',
   ate:P=>(P.c.conf||0)>=3,tempo:20,resultado:P=>`${P.c.conf||0} conflito(s) pegos, ${P.c.bugMain||0} bug(s) na main.`,
   erros:['Achar que a integração substitui as fronteiras: ela só detecta, e cada volta custa retrabalho.']}),
 Q('Três trilhas, 10 demandas/min e <b>você revisa 3 PRs por minuto</b>. O que sobe?',['Velocidade','A fila de revisão, e bugs passam com a pressa','Nada','Conflitos'],1,
  'O gargalo é a revisão. Fila longa vira carimbo. No projeto: no máximo 3 trilhas com código ativas para um revisor.',
  {titulo:'Revisor afogado',situacao:'Mais produção do que revisão.',skill:'orquestracao',setup:{trilhas:3,demandas:10,revisao:3},rotulo:'revisor afogado',
   ate:P=>(P.s.fila||[]).length>=7,tempo:20,resultado:P=>`Fila de revisão: ${(P.s.fila||[]).length} PRs; ${P.c.bugMain||0} bug(s) passaram.`,
   erros:['Medir produtividade por PRs abertos.','Aumentar subagentes quando o gargalo é revisão.']}),
 Q('Uma trilha só, 8 demandas/min, revisão folgada. Onde o trabalho acumula?',['Na revisão','Na fila da trilha (backlog)','Na main','Em lugar nenhum'],1,
  'Um agente sequencial não dá conta; paralelizar o que é independente resolve, até o limite da revisão.',
  {titulo:'Uma trilha só',situacao:'1 trilha, 8 demandas/min.',skill:'orquestracao',setup:{trilhas:1,demandas:8,revisao:12},rotulo:'sequencial',
   ate:P=>backlog(P)>=5,tempo:20,resultado:P=>`Backlog nas trilhas: ${backlog(P)}; ${P.c.merged||0} entregas.`,
   erros:['Achar que paralelizar é sempre melhor: só o que é independente no grafo.']}),
 Q('60% das demandas são determinísticas (formatar, calcular margem) e vão para o agente. Qual o efeito?',['Mais qualidade','Custo por entrega sobe e aparecem erros que um script não teria','Nenhum','Menos fila'],1,
  'Caminho conhecido → workflow ou código. Agente para o que é imprevisível.',
  {titulo:'Agente para tudo',situacao:'60% determinístico, tudo via agente.',skill:'quandoNao',antes:{determ:60},setup:{determ:60,workflow:false,demandas:8},rotulo:'agente para tudo',
   ate:P=>(P.c.merged||0)>=8,tempo:20,resultado:P=>`${tpm(P)}k tokens por entrega; ${P.c.retrab||0} retrabalho(s).`,
   erros:['“Já que temos agentes, usa para tudo.”','Pedir ao LLM o cálculo da margem “com temperatura 0”.']})],

skills:[
 {id:'loop',nome:'Loop do agente e workflow × agente',curto:'Loop',
  main:Q('Sem TDD, o que o agente faz com mais frequência?',['Para cedo e declara pronto com bug','Nunca termina','Recusa tarefas'],0,'Agentes tendem a declarar sucesso cedo; o portão é teste + definição de pronto.',
   {setup:{trilhas:1,tdd:false,contexto:true,demandas:8},rotulo:'sem TDD',ate:P=>(P.c.merged||0)>=6,tempo:20,resultado:P=>`${P.c.bugMain||0} bug(s) na main em ${P.c.merged||0}.`}),
  nar:Q('Qual a diferença essencial entre workflow e agente?',['O modelo usado','Quem decide o próximo passo: o código ou o modelo','O número de tools'],1,'Workflow: caminho no código. Agente: caminho decidido pelo modelo.'),
  devil:Q('Um agente com bom modelo dispensa critério de parada, certo?',['Certo','Não: todo loop precisa de teto de passos e de verificação externa (testes, build)','Só em produção'],1,'O modelo não é o portão.'),
  explica:'Agente = LLM + tools + laço: pensa → age → observa → repete até a meta ou um limite. Precisa de <b>critério de parada</b>, <b>teto</b> e <b>verificação</b> (teste, build). Padrões de workflow (chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer) resolvem muito antes de precisar de agente.',
  reteste:Q('Classificar a pergunta e mandar para RAG ou para a tool de taxas é…',['Um agente autônomo','Um workflow de routing','Fine-tuning'],1,'Caminho definido no código.'),
  tarefa:{texto:'Com uma trilha e 6 demandas/min, chegue a <b>8 entregas na main sem nenhum bug</b>.',setup:{trilhas:1,tdd:false,contexto:false,memoria:false,demandas:6,revisao:10},check:P=>(P.c.merged||0)>=8&&!(P.c.bugMain),
   dica:'O agente precisa de contexto e de um portão de teste. Ligue os dois e “Reiniciar palco”.',ok:'Contexto + TDD: o loop termina no lugar certo.'}},
 {id:'orquestracao',nome:'Orquestrador, subagentes e paralelismo',curto:'Orquestração',
  main:Q('Três trilhas, 10 demandas/min, 3 revisões/min. Onde estoura?',['Nas trilhas','Na fila de revisão','No contexto'],1,'Gargalo é revisão.',
   {setup:{trilhas:3,demandas:10,revisao:3},rotulo:'revisor afogado',ate:P=>(P.s.fila||[]).length>=6,tempo:20,resultado:P=>`Fila: ${(P.s.fila||[]).length} PRs.`}),
  nar:Q('Qual fase pode começar sem a F1 (LLM)?',['F2 RAG','F4a Motor','F6b Tools','F3a Evals'],1,'O motor não depende do LLM.'),
  devil:Q('Se a fila de revisão cresce, a solução é pôr mais subagentes, certo?',['Certo','Não: mais produção piora a fila; limite as trilhas à capacidade de revisão ou aumente a revisão','Tanto faz'],1,'WIP dimensionado pelo gargalo.'),
  explica:'Orquestrador quebra a tarefa e delega a subagentes com <b>contexto próprio</b>. Paralelize só o que é independente no <b>grafo de dependências</b> (ondas = camadas do grafo). O limite é a <b>revisão humana</b>: no projeto, no máximo 3 trilhas com código ativas. Multiagente custa muitos tokens (relato da Anthropic: ~15× um chat no sistema de pesquisa deles).',
  reteste:Q('F4c (chat explica a decisão) depende de:',['F4b e F6b','Só F1','F8','Nada'],0,'Motor com camadas e tool calling.'),
  tarefa:{texto:'Você é o único revisor (<b>no máximo 4 revisões/min</b>). Entregue <b>8 na main sem bug</b> sem a <b>fila de revisão</b> passar de <b>4</b> em nenhum momento.',setup:{trilhas:3,demandas:8,revisao:4},restricao:c=>c.revisao<=4,check:P=>(P.c.merged||0)>=8&&!(P.c.bugMain)&&P.s.filaMax<=4,
   dica:'Produção acima da revisão enche a fila. Reduza trilhas (ou demandas) e use “Reiniciar palco”.',ok:'WIP do tamanho da revisão: a fila não vira carimbo.'}},
 {id:'contexto',nome:'Contexto e memória',curto:'Contexto',
  main:Q('Contexto de 200k tokens por tarefa. O que sobe?',['Acerto','Retrabalho e custo','Nada'],1,'Contexto demais atrapalha.',
   {setup:{ctxTam:200,demandas:8},rotulo:'200k',ate:P=>(P.c.merged||0)>=6,tempo:20,resultado:P=>`${P.c.retrab||0} retrabalhos, ${tpm(P)}k por entrega.`}),
  nar:Q('Formato das entradas do LEARNINGS no projeto:',['Livre','data · contexto · lição · como aplicar','Só o título'],1,'Padronizado para agentes aplicarem.'),
  devil:Q('Colar o repositório inteiro no prompt é o melhor contexto possível, não?',['Sim','Não: dilui a atenção e encarece; arquivo principal curto, detalhes ligados e carregados quando a tarefa pede','Sim, se a janela couber'],1,'Context engineering é seleção.'),
  explica:'<b>AGENTS.md curto</b> (princípios, stack, comandos, limites) + documentos ligados carregados sob demanda. <b>Memória</b> persiste entre sessões em arquivos (CONTEXT.md, LEARNINGS.md, resumos de fase). Contexto insuficiente → o agente inventa; excessivo → atenção diluída e custo alto.',
  reteste:Q('Um agente inventou a versão do Spring AI. Que regra do AGENTS.md teria evitado?',['“Seja preciso”','“Confirme versões e endpoints na documentação oficial; não invente”','“Use a versão mais nova”'],1,'Verificar em vez de lembrar.'),
  tarefa:{texto:'Partindo de agentes sem AGENTS.md e com 180k tokens por tarefa, entregue <b>10 na main</b> com <b>no máximo 1 retrabalho</b> e <b>nenhum bug</b>.',setup:{contexto:false,ctxTam:180,memoria:false,demandas:8},check:P=>(P.c.merged||0)>=10&&(P.c.retrab||0)<=1&&!(P.c.bugMain),
   dica:'Duas coisas: o AGENTS.md e o tamanho do contexto (30k a 60k). Depois “Reiniciar palco”.',ok:'Contexto certo, no tamanho certo.'}},
 {id:'harness',nome:'Harness: fronteiras, integração e portões',curto:'Harness',
  main:Q('Três trilhas sem fronteiras e sem integração. O que chega à main?',['Nada de errado','Bugs vindos de conflitos semânticos','Conflitos de git'],1,'O git aceita, a aplicação quebra.',
   {setup:{trilhas:3,fronteiras:false,integracao:false,demandas:8},rotulo:'sem fronteiras',ate:P=>(P.c.bugMain||0)>=2,tempo:20,resultado:P=>`${P.c.bugMain||0} bugs na main.`}),
  nar:Q('O git fez merge sem conflito, mas a aplicação não sobe. Causa provável no projeto?',['Bug do git','Chave duplicada no YAML (conflito semântico)','Falta de GPU'],1,'Lição registrada no LEARNINGS.'),
  devil:Q('Com branch de integração, fronteiras são desnecessárias, certo?',['Certo','Não: a integração detecta, mas cada conflito volta como retrabalho; fronteiras evitam que nasça','Certo, se o CI for rápido'],1,'Prevenir > detectar.'),
  explica:'Harness = tudo em volta do modelo: <b>fronteiras</b> (pacotes e config por trilha, donos de arquivos comuns), <b>branch de integração</b> com <code>verify</code> completo, <b>TDD e definição de pronto</b>, <b>nunca desabilitar teste</b>, hooks, CI sem LLM e revisão humana.',
  reteste:Q('Como o projeto evitou a chave duplicada no application.yml?',['Proibindo YAML','config/&lt;trilha&gt;.yml importado por spring.config.import','Revisando com mais atenção'],1,'Cada trilha no próprio arquivo.'),
  tarefa:{texto:'Com <b>3 trilhas em paralelo</b>, entregue <b>10 na main sem nenhum bug</b>.',setup:{trilhas:3,fronteiras:false,integracao:false,tdd:false,demandas:8,revisao:10},restricao:c=>c.trilhas>=3,check:P=>(P.c.merged||0)>=10&&!(P.c.bugMain),
   dica:'Fronteiras evitam o conflito; integração pega o que escapa; TDD ajuda a revisão. Depois “Reiniciar palco”.',ok:'Três trilhas, main verde.'}},
 {id:'quandoNao',nome:'Quando NÃO usar agente (LLM não decide)',curto:'Quando não',
  main:Q('60% das tarefas são determinísticas e vão para o agente. O que sobe?',['Qualidade','Tokens por entrega','Fila de revisão'],1,'Paga para errar o que um script faz certo.',
   {setup:{determ:60,workflow:false,demandas:8},rotulo:'agente para tudo',ate:P=>(P.c.merged||0)>=6,tempo:20,resultado:P=>`${tpm(P)}k tokens por entrega.`}),
  nar:Q('Quem deve calcular a parcela máxima de um consignado?',['O LLM com temperatura 0','O motor em Java, com trace','O LLM citando a norma'],1,'Cálculo determinístico e auditável.'),
  devil:Q('Temperatura 0 torna o LLM determinístico o bastante para decidir crédito, certo?',['Certo','Não: a saída muda entre versões, quantizações e hardware, e não há trace para auditoria','Certo, com guardrail'],1,'ADR 0002.'),
  explica:'Caminho conhecido ou resposta exata → <b>código ou workflow</b>. LLM <b>interpreta, extrai e explica</b>; motor <b>decide e calcula</b> com trace (ADR 0002). No smoke real, o modelo afirmou elegibilidade com confiança ALTA: virou regra de arquitetura. Agente só quando o caminho não dá para prever e o resultado dá para verificar.',
  reteste:Q('Em qual módulo ChatClient do Spring AI pode aparecer?',['domain','application','adapters','qualquer um'],2,'ArchUnit barra nos outros.'),
  tarefa:{texto:'Com <b>60% de tarefas determinísticas</b> e <b>pelo menos 40k tokens de contexto</b>, entregue <b>10 na main</b> com <b>no máximo 30k tokens por entrega</b>.',setup:{determ:60,workflow:false,ctxTam:60,demandas:8},restricao:c=>c.determ>=60&&c.ctxTam>=40,check:P=>(P.c.merged||0)>=10&&tpm(P)<=30,
   dica:'O que é determinístico não precisa de agente.',ok:'Script para o previsível, agente para o resto.'}}],

diagnostico:[
 Q('O que diferencia um agente de um workflow?',['O modelo','Quem decide o próximo passo','A linguagem','O número de prompts','Não sei'],1,'',{skill:'loop'}),
 Q('O que limita o número de subagentes em paralelo num projeto com um revisor?',['A GPU','A capacidade de revisão','O GitHub','O Maven','Não sei'],1,'',{skill:'orquestracao'}),
 Q('Mais contexto no prompt…',['Sempre melhora','Pode piorar atenção e custo','Não afeta','Reduz custo','Não sei'],1,'',{skill:'contexto'}),
 Q('Merge sem conflito no git garante que o sistema sobe?',['Sim','Não: há conflitos semânticos','Só em Java','Só com CI','Não sei'],1,'',{skill:'harness'}),
 Q('Cálculo de margem consignável deve ficar com…',['O LLM','Código determinístico','O usuário','O revisor','Não sei'],1,'',{skill:'quandoNao'})],

final:{pergunta:Q('Olhe o palco: tudo desligado e três trilhas a todo vapor. O que você faz <b>primeiro</b>?',['Mais subagentes para escoar','Contexto e portões (AGENTS.md, TDD, fronteiras, integração) e trilhas no tamanho da revisão','Contexto maior','Trocar de modelo'],1,'Primeiro o harness e o WIP; depois otimiza custo.',
  {setup:{trilhas:3,demandas:10,revisao:4,contexto:false,memoria:false,fronteiras:false,integracao:false,tdd:false,determ:50,workflow:false,ctxTam:150},rotulo:'harness em pane',tempo:6}),
 tarefa:{texto:'Recupere o time <b>mantendo 50% de tarefas determinísticas e revisão ≤ 4/min</b>: <b>10 na main</b>, <b>no máximo 1 bug</b>, <b>fila de revisão nunca acima de 5</b> e <b>no máximo 40k tokens por entrega</b>. Arrume e use “Reiniciar palco”.',
  setup:{trilhas:3,demandas:10,revisao:4,contexto:false,memoria:false,fronteiras:false,integracao:false,tdd:false,determ:50,workflow:false,ctxTam:150},restricao:c=>c.determ>=50&&c.revisao<=4,
  check:P=>(P.c.merged||0)>=10&&(P.c.bugMain||0)<=1&&P.s.filaMax<=5&&tpm(P)<=40,
  dica:'AGENTS.md, TDD, fronteiras, integração, contexto 30k–60k, determinístico para script e 1 trilha (ou menos demandas).',ok:'Harness de pé: rápido, barato e com main verde.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (do simples ao complexo)',blocos:[{tipo:'acordeao',intro:'Cases 2 e 5 são do projeto pessoal Assistente Consignado; os demais são hipotéticos.',itens:[
  ['Case 1 · Feature grande com um agente (hipotético)','<p><b>Contexto.</b> Um agente implementa um módulo novo. <b>Problema.</b> Ele inventa uma API de biblioteca. <b>Objetivo.</b> Código que compila e segue o projeto.</p><ol><li>CLAUDE.md com “confirme na documentação oficial”.</li><li>Testes antes.</li><li>Revisão do PR.</li></ol><div class="callout"><b>Aprendizado.</b> Regras explícitas mudam o comportamento do agente.</div>'],
  ['Case 2 · Cinco trilhas do consignado (projeto)','<p><b>Contexto.</b> 9 fases, um desenvolvedor revisando. <b>Problema.</b> Velocidade sem perder qualidade.</p><ol><li>Grafo de dependências no roadmap.</li><li>Onda 0 cria estrutura e convenções.</li><li>Uma branch e worktree por trilha.</li><li>Resumo e lições por fase.</li><li>Branch de integração e revisão.</li></ol><p><b>Resultado.</b> Onda 1 integrada; Onda 2 com três fases entregues.</p><div class="callout"><b>Aprendizado.</b> O gargalo é a revisão; dimensione as trilhas por ela.</div>'],
  ['Case 3 · FAQ de RH com LLM (hipotético)','<p><b>Problema.</b> O protótipo chama a API do fornecedor direto do controller. <b>Objetivo.</b> Trocar de modelo e testar sem custo.</p><ol><li>Porta <code>LanguageModelPort</code> no domínio.</li><li>Chamada ao fornecedor num adapter.</li><li>Service testado com mock; adapter com WireMock.</li></ol><p><b>Alternativa.</b> Cliente do fornecedor no service (rápido hoje, caro amanhã).</p><div class="callout"><b>Aprendizado.</b> O primeiro benefício da porta é testabilidade.</div>'],
  ['Case 4 · Migração de 200 serviços (hipotético)','<p><b>Contexto.</b> Migração de framework com agentes. <b>Problema.</b> Padrões diferentes, testes frágeis, revisão impossível em tudo. <b>Restrições.</b> Prazo, risco de produção.</p><ol><li>Guia de migração como contexto.</li><li>Lote piloto com revisão completa; lições viram regras.</li><li>Critério de pronto automatizado.</li><li>Revisão por amostragem nos lotes seguintes.</li><li>Métricas de retrabalho por lote.</li></ol><p><b>Alternativa.</b> Manual (lenta) ou totalmente automática (arriscada).</p><div class="callout"><b>Aprendizado.</b> Lições do piloto escalam pelo contexto.</div>'],
  ['Case 5 · O modelo afirmou elegibilidade (projeto)','<p><b>Problema.</b> No smoke real, o modelo afirmou que uma pessoa era elegível, com confiança ALTA. <b>Restrições.</b> Modelo local de 8B, GPU de 8 GB, sem dados reais.</p><ol><li>ADR 0002: LLM explica, código decide.</li><li>Motor em Java puro com trace (F4a), em paralelo ao chat.</li><li>Guardrail troca por recusa respostas que afirmam elegibilidade ou trazem R$/% sem origem.</li><li>F4c (planejada): o chat chama o motor e explica a partir do trace.</li></ol><div class="callout"><b>Aprendizado.</b> Achado de smoke vira regra de arquitetura.</div>'],
  ['Case 6 · Instituição com vários modelos e auditoria (hipotético)','<p><b>Contexto.</b> Modelo hospedado para atendimento, local para dados sensíveis, e prova ao regulador de cada decisão. <b>Restrições.</b> LGPD, custo, latência, retenção.</p><ol><li>Papéis separados: chat público, extração interna, juiz de evals.</li><li>Um adapter por fornecedor atrás da mesma porta.</li><li>Decisão no motor, com versão da política e trace persistidos.</li><li>LLM explica; texto logado com a versão do prompt.</li></ol><p><b>Decisão.</b> A auditoria guarda o trace do motor, não o texto do LLM.</p><div class="callout"><b>Aprendizado.</b> Arquitetura por papel otimiza custo e privacidade separadamente.</div>']]}]},
 {tipo:'grupo',titulo:'No projeto: estrutura, decisões e lições',blocos:[
  {tipo:'tabela',titulo:'Branches do repositório',head:['Branch','Onda','Estado'],rows:[['onda-0/fundacao','0','pronta'],['trilha-a/f1-perguntas','1','na integração'],['trilha-b/f4a-motor','1','na integração'],['trilha-c/conteudo-onda1','1','na integração'],['trilha-d/f6a-bcb','1','na integração'],['trilha-e/f3a-evals','1–2','na integração'],['integracao/onda-1','1','integrada'],['trilha-a/f2-rag','2','reingestão pendente'],['trilha-b/f4b-motor','2','P16 pendente'],['trilha-d/f6b-tools','2','re-smoke pendente']]},
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Alternativa','Por quê'],rows:[['Trilhas em vez de fila','9 fases em sequência','Dependências reais são poucas.'],['Máximo de 3 trilhas com código ativas','todas ao mesmo tempo','Um único revisor humano.'],['Branch de integração antes do merge','merge direto','Pega conflitos semânticos.'],['Config por trilha','um application.yml compartilhado','Lição do YAML duplicado.'],['Hexagonal com 4 módulos Maven','pacotes num módulo só','<code>domain</code> nem tem Spring no classpath.'],['Use case como @Bean no bootstrap','@Service no use case','<code>application</code> sem anotação do Spring.'],['Motor próprio','DMN / Drools','Política como dado tipado, trace sob medida, zero dependência.'],['LLM não decide (ADR 0002)','modelo responde elegibilidade','Smoke mostrou elegibilidade afirmada com confiança ALTA.']]},
  {tipo:'lista',titulo:'Como foi feito',itens:['Harness: <code>AGENTS.md</code> curto, <code>docs/ai/CONTEXT.md</code>, <code>LEARNINGS.md</code>, <code>docs/ai/work/&lt;slug&gt;/</code> com spec, plano, tarefas e resumo.','Onda 0 sequencial: Maven multimódulo (<code>domain</code>, <code>application</code>, <code>adapters</code>, <code>bootstrap</code>), pacotes vazios por trilha, <code>ArquiteturaTest</code>, CI no GitHub Actions sem LLM, compose, smoke de modelos.','Use cases como <code>@Bean</code> em <code>LlmConfig</code>, <code>MotorConfig</code>, <code>BcbConfig</code>.','Onda 1 com A, B, C, D + E; integração em <code>integracao/onda-1</code>. Onda 2: F2 e F4b sobre bases antigas (precisam de rebase), F6b sobre a integração.','Worktrees locais ignorados no git; LEARNINGS com merge por união (<code>.gitattributes</code>).','Arquivos: <code>CLAUDE.md</code>, <code>AGENTS.md</code>, <code>docs/roadmap.md</code>, <code>docs/adr/0001…0004</code>, <code>pom.xml</code>, <code>ArquiteturaTest.java</code>.']},
  {tipo:'lista',titulo:'Lições',itens:['Duas trilhas criaram a raiz <code>assistente:</code>; o git não acusou conflito e o Spring não subiu.','O script de build silencioso mostrava “testes executados: 0” em multi-módulo; contar pelos relatórios do surefire.','Initializr apontava um milestone do Spring AI; a versão GA estava no Maven Central.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['LLM como regra de negócio','Funciona na demo, falha em produção sem explicação.','alto'],['Agentes no mesmo arquivo','Conflitos e sobrescritas.','alto'],['Merge sem build integrado','Conflito semântico chega à main.','alto'],['Aceitar “pronto” do agente','Sem teste e revisão, o pronto é otimista.','alto'],['Desabilitar teste para passar','Proibido no AGENTS.md.','alto'],['Tipos do fornecedor no domínio','Cada troca de versão quebra o núcleo.','alto'],['Contexto gigante e desatualizado','Agente segue regra velha.','médio'],['Testes que chamam o modelo real','Lentos, caros e não determinísticos.','médio'],['Abstração cedo demais','Portas com 15 métodos “para o futuro”.','médio'],['Multiagente para tarefa sequencial','Tokens multiplicados sem ganho.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Escolha','Ganha','Paga'],rows:[['Mais trilhas paralelas','Velocidade','Revisão vira gargalo, mais conflitos'],['Contexto detalhado','Menos erros','Custo de manter e de leitura'],['Integração frequente','Conflitos cedo','Coordenação'],['Hexagonal com módulos','Testabilidade, troca de provedor','Mais arquivos e mapeamentos'],['Motor determinístico','Reprodutível, auditável','Toda regra modelada como dado'],['Local-first','Custo zero, privacidade','Qualidade menor que modelos de ponta']]},
  {tipo:'tabela',titulo:'Como dividir o trabalho com agentes',head:['Critério','Um agente, sequencial','Trilhas paralelas (projeto)','Muitos agentes livres'],rows:[['Velocidade','Baixa','Alta','Alta no início'],['Conflitos','Nenhum','Controlados por convenção','Frequentes'],['Carga de revisão','Baixa','Alta, limitada a 3 trilhas','Ingerenciável']]},
  {tipo:'tabela',titulo:'Onde colocar a decisão',head:['Critério','LLM decide','Motor decide, LLM explica'],rows:[['Reprodutível','Não','Sim'],['Explicável','Texto plausível','Trace regra a regra'],['Testável','Só com evals estatísticas','Testes unitários e golden cases'],['Custo de mudar a regra','Reescrever prompt e reavaliar','Nova versão da política'],['Linguagem natural','Muito bem','Precisa do LLM para extrair a persona']]},
  {tipo:'tabela',titulo:'Estilos de arquitetura',head:['Critério','Camadas','Hexagonal','Clean'],rows:[['Dependência','Serviço → infraestrutura','Infraestrutura → núcleo','Infraestrutura → núcleo'],['Interfaces','Opcionais','Portas obrigatórias','Portas + entidades + casos de uso'],['Burocracia','Baixa','Média','Alta']],nota:'Hexagonal e Clean compartilham a regra de dependência.'},
  {tipo:'lista',titulo:'Quando não vale (nem hexagonal nem agente)',itens:['Protótipo de um dia: chame o modelo direto e jogue fora.','Tarefas puramente criativas sem regra de negócio.','Caminho conhecido e repetitivo: script.']}]},
 {tipo:'grupo',titulo:'Modos avançados (peça no chat)',blocos:[{tipo:'lista',itens:['<b>Microscópio:</b> o que um agente lê e decide nos primeiros 5 minutos de uma fase, arquivo por arquivo.','<b>Microscópio:</b> o que acontece no Spring quando o @Bean do ResponderPerguntaService é criado e injetado.','<b>Falhas:</b> duas trilhas mexendo no mesmo pom; como a convenção evita.','<b>Falhas:</b> o domínio importando um tipo do Spring AI e o ArchUnit falhando o build.','<b>Arquiteto:</b> planeje a Onda 3 com 3 trilhas: ordem, riscos e critérios de pronto.','<b>Arquiteto:</b> assistente com três modelos (chat, extração, juiz) e auditoria.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Git e branches · Testes automatizados · Portas e adapters · Determinismo'],['Dependentes','Loop do agente · Workflow × agente · Context engineering · Grafo de dependências · Convenções anti-conflito · Isolamento de provedor'],['Avançados','Orquestrador e subagentes · Revisão como gargalo · Memória de lições · Roteamento por papel · Auditoria · Fitness functions'],['Próximos labs','MCP e tool calling · Guardrails e human-in-the-loop · LLMOps']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Escreva três regras de AGENTS.md para um projeto seu.',partes:[['Uma resposta possível.','“Rode ./mvnw verify antes de concluir; nunca desabilite teste”; “Confirme versões e endpoints na documentação oficial”; “Cada módulo tem dono; mudanças fora do seu pacote vão em PR separado”. Curtas, verificáveis, com o porquê em documento ligado.']]},
  {q:'Seu chefe quer que o LLM “aprove automaticamente” propostas pequenas. Como você responde?',partes:[['Uma resposta possível.','O motor aprova (regras explícitas, versão da política e trace); o LLM coleta dados e explica. Sem trace não há defesa em auditoria nem como reproduzir a decisão.']]},
  {q:'Desenhe as portas para o chat consultar taxas do BCB.',partes:[['Uma resposta possível.','Porta de entrada <code>ConsultarTaxasDeJurosUseCase</code> (application), de saída <code>TaxasDeJurosPort</code> (domain), adapter <code>OlindaTaxasDeJurosAdapter</code>. A tool do LLM chama a porta de entrada.']]}]},
 {tipo:'revelar',titulo:'Banco de perguntas dos labs anteriores',itens:[
  ['Por que no máximo 3 trilhas com código ativas?','Capacidade de revisão de uma pessoa','Revisão humana é o portão.'],
  ['Por que use cases são @Bean no bootstrap e não @Service?','Para application não depender do Spring','Java puro, testável sem contexto.'],
  ['Trocar o provedor só do papel juiz das evals muda…','Só a config e o adapter do papel juiz','ADR 0003: papéis separados.'],
  ['Um teste chama o Ollama real e falha às vezes. Melhor correção?','WireMock no adapter e modelo real em evals','CI determinístico; qualidade se mede com evals.'],
  ['O usuário pergunta “posso pegar R$ 10.000?”. Quem calcula a parcela máxima?','O motor em Java','Temperatura 0 não garante conta certa.']].map(r=>({q:r[0],partes:[['Resposta.',r[1]],['Por quê.',r[2],'mid']]}))},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Agente','LLM usando tools num laço até a meta.'],['Subagente','Agente delegado, com contexto próprio.'],['Harness','Instruções, tools, hooks, memória e portões em volta do modelo.'],['Trilha','Linha de trabalho com fases e branch próprias.'],['Onda','Fases que podem rodar em paralelo.'],['Worktree','Cópia de trabalho do git ligada a outra branch.'],['Conflito semântico','Merge sem conflito textual que quebra o comportamento.'],['LEARNINGS','Registro de lições do projeto.'],['Porta / Adapter','Interface do núcleo / implementação para uma tecnologia.'],['ADR','Registro curto de decisão de arquitetura.'],['Trace','Registro passo a passo de como uma decisão foi tomada.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://www.anthropic.com/engineering/building-effective-agents">Anthropic — Building effective agents</a>','<a href="https://www.anthropic.com/engineering/multi-agent-research-system">Anthropic — How we built our multi-agent research system</a>','<a href="https://docs.claude.com/en/docs/claude-code/overview">Claude Code — documentação</a>','<a href="https://agents.md/">AGENTS.md</a>','<a href="https://git-scm.com/docs/git-worktree">Git — worktree</a>','<a href="https://alistair.cockburn.us/hexagonal-architecture/">Alistair Cockburn — Hexagonal Architecture</a>','<a href="https://www.archunit.org/userguide/html/000_Index.html">ArchUnit — User Guide</a>','<a href="https://adr.github.io/">ADR — Architecture Decision Records</a>']}]
};

/* ---------- extras do lab livre (dos labs antigos) ---------- */
const brl=v=>'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
window.TEMA.labExtra=function(box,{P,el,H,codeBlock}){
 /* 1. grafo de ondas */
 const N={O0:'Onda 0 · esqueleto',C:'C · Conteúdo',F1:'F1 · LLM',F4a:'F4a · Motor',F6a:'F6a · BCB',F2:'F2 · RAG',F3a:'F3a · Evals',F4b:'F4b · Camadas',F6b:'F6b · Tools',F4c:'F4c · Chat explica',F5:'F5 · Mercado',F7:'F7 · MCP',F3b:'F3b · Evals RAG/tools',F8:'F8 · Fine-tuning',F9:'F9 · Operação'};
 const D={O0:[],C:[],F1:['O0'],F4a:['O0','C'],F6a:['O0'],F2:['F1','C'],F3a:['F1','C'],F4b:['F4a'],F6b:['F1','F6a','F4a'],F4c:['F4b','F6b'],F5:['F2','F4b'],F7:['F4b','F6b'],F3b:['F2','F3a','F6b'],F8:['F3a'],F9:['F3b','F5','F7','F8']};
 const done=new Set(['O0','C','F1','F4a','F6a','F3a','F2','F4b','F6b']);let cap=3;const grid=el('div',{class:'row'}),info=el('div',{class:'stack'});
 function draw(){const av=Object.keys(N).filter(k=>!done.has(k)&&D[k].every(d=>done.has(d)));
  grid.replaceChildren(...Object.keys(N).map(k=>{const st=done.has(k)?'feita':av.includes(k)?'liberada':'bloqueada';
   return el('button',{class:'seg'+(st==='feita'?' on':''),title:D[k].length?'depende de '+D[k].join(', '):'sem dependências',on:{click:()=>{if(done.has(k)){const rm=x=>{done.delete(x);Object.keys(D).forEach(y=>{if(D[y].includes(x)&&done.has(y))rm(y)})};rm(k)}else if(av.includes(k)){done.add(k);P.send('orq','sA','ok')}draw()}}},N[k]+' · '+st)}));
  const waves=[],sim=new Set(done);let g=0;while(sim.size<Object.keys(N).length&&g++<20){const w=Object.keys(N).filter(k=>!sim.has(k)&&D[k].every(d=>sim.has(d)));if(!w.length)break;for(let i=0;i<w.length;i+=cap){const c=w.slice(i,i+cap);waves.push(c);c.forEach(x=>sim.add(x))}}
  info.replaceChildren(H('p',null,`<b>${done.size}/${Object.keys(N).length}</b> fases concluídas · <b>${av.length}</b> liberadas agora · <b>${waves.length}</b> rodadas restantes com ${cap} trilha(s) ativas`),el('ol',null,waves.map(w=>el('li',null,w.map(x=>N[x]).join(' · ')))))}
 const capIn=el('input',{type:'range',min:1,max:5,step:1,'aria-label':'Trilhas ativas',on:{input:e=>{cap=+e.target.value;capOut.textContent=cap;draw()}}});capIn.value=3;const capOut=el('b',null,'3');
 box.append(H('h3',null,'Grafo de fases (toque para marcar ou desmarcar)'),H('p','muted','Dependências do <code>docs/roadmap.md</code> do projeto. O estado inicial reflete as branches (ainda sem merge na main).'),el('label',{class:'stack',style:'gap:2px'},el('span',null,'Trilhas com código ativas (capacidade de revisão): ',capOut),capIn),grid,info);draw();
 /* 2. merge que não conflitou */
 let porTrilha=false;const m=el('div',{class:'stack'});
 function md(){const A=porTrilha?'# config/llm.yml\nassistente:\n  llm:\n    chat:\n      modelo: qwen3:8b':'# application.yml (trilha A)\nassistente:\n  llm:\n    chat:\n      modelo: qwen3:8b';
  const B=porTrilha?'# config/bcb.yml\nassistente:\n  bcb:\n    olinda:\n      timeout-leitura: 15s':'# application.yml (trilha D)\nassistente:\n  bcb:\n    olinda:\n      timeout-leitura: 15s';
  const M=porTrilha?'# application.yml\nspring:\n  config:\n    import: classpath:config/llm.yml, classpath:config/bcb.yml':'# application.yml depois do merge (sem conflito no git)\nspring:\n  application:\n    name: assistente\nassistente:\n  llm:\n    chat:\n      modelo: qwen3:8b\nlogging: ...\n~ assistente:            # ← chave duplicada\n  bcb:\n    olinda:\n      timeout-leitura: 15s';
  m.replaceChildren(codeBlock(A),codeBlock(B),codeBlock(M,'auto'),H('div','callout'+(porTrilha?'':' warn'),porTrilha?'Cada trilha no próprio arquivo: nada a disputar. verify verde na branch de integração.':'git merge: OK, sem conflito. ./mvnw verify: contexto Spring não sobe (chave duplicada no YAML). Só a branch de integração pegou.'));
  P.path(['sA','integ','rev'],porTrilha?'ok':'fail')}
 box.append(H('h3',null,'O merge que não conflitou'),el('button',{class:'seg',on:{click:e=>{porTrilha=!porTrilha;e.currentTarget.classList.toggle('on',porTrilha);e.currentTarget.textContent='Config por trilha: '+(porTrilha?'sim':'não');md()}}},'Config por trilha: não'),m);md();
 /* 3. quem decide */
 let temp=.7,prov='ollama';const out=el('div',{class:'stack'});
 function run(){let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};const ben=3000,outras=300,margem=Math.floor(ben*.35*100)/100,livre=margem-outras;const llm=[];
  for(let i=0;i<20;i++){let v=livre;const r=rnd();if(r<temp*.55)v=livre*(1+(rnd()-.5)*.6*temp);else if(r<temp*.75)v=margem;llm.push(Math.round(v*100)/100)}
  const uniq=new Set(llm.map(v=>v.toFixed(2))).size,certos=llm.filter(v=>Math.abs(v-livre)<.005).length;
  const files={ollama:['adapters/out/llm/OllamaLanguageModelAdapter.java','config/llm.yml'],openai:['adapters/out/llm/OpenAiLanguageModelAdapter.java (novo)','config/llm.yml','pom do adapters (+ starter OpenAI)'],anthropic:['adapters/out/llm/AnthropicLanguageModelAdapter.java (novo)','config/llm.yml','pom do adapters (+ starter Anthropic)']}[prov];
  out.replaceChildren(el('div',{class:'well stack'},H('b',null,'LLM decide'),H('p',null,`<b>${uniq}</b> valores distintos em 20 · <b>${certos}/20</b> corretos`),el('div',{class:'row'},llm.slice(0,10).map(v=>el('span',{class:'chip '+(Math.abs(v-livre)<.005?'ok':'fail')},brl(v)))),H('p','muted','Sem trace: não há como explicar por que deu esse valor.')),
   el('div',{class:'well stack'},H('b',null,'Motor decide'),H('p',null,'<b>1</b> valor em 20 · <b>20/20</b> corretos'),H('p',null,`APLICADO · margem = 3.000 × 35% = <b>${brl(margem)}</b><br>APLICADO · já comprometido: ${brl(outras)}<br>PASSOU · parcela máxima: <b>${brl(livre)}</b>`)),
   el('div',{class:'well stack'},H('p','kicker','Para trocar de provedor para '+prov+', muda só:'),el('ul',null,files.map(f=>el('li',null,el('code',null,f)))),H('p','muted','domain/ e application/ ficam intocados. O ArchUnit garante isso.')));
  P.send('sA','integ',certos<20?'fail':'ok')}
 const tIn=el('input',{type:'range',min:0,max:1.5,step:.1,'aria-label':'Temperatura',on:{input:e=>{temp=+e.target.value;tOut.textContent=temp.toFixed(1);run()}}});tIn.value=.7;const tOut=el('b',null,'0.7');
 const pv=el('div',{class:'row'},['ollama','openai','anthropic'].map(p=>el('button',{class:'seg'+(p==='ollama'?' on':''),on:{click:e=>{pv.querySelectorAll('button').forEach(b=>b.classList.remove('on'));e.currentTarget.classList.add('on');prov=p;run()}}},p)));
 box.append(H('h3',null,'Quem decide: o LLM ou o motor?'),H('p','muted','Simulação: o “LLM” é um gerador aleatório que imita a variabilidade de um modelo; o motor usa a regra do projeto (35% do benefício, arredondado para baixo). Persona sintética: aposentado RGPS, benefício R$ 3.000,00, já desconta R$ 300,00. Pergunta: qual a parcela máxima?'),
  el('label',{class:'stack',style:'gap:2px'},el('span',null,'Temperatura do LLM simulado: ',tOut),tIn),H('p','kicker','Provedor do LLM'),pv,out);run()};
})();
