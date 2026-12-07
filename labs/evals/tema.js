/* Tema: Evals e LLM-as-judge (migra o "Lab de Evals e LLM-as-judge"). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const taxa=P=>P.c.rod?Math.round((P.c.dOk||0)/P.c.rod*100):0;
const kap=c=>(c.juizBom?.72:.42)+(c.temp0?.05:-.05);
const bias=c=>c.juizBom?0:.45;
const gauss=r=>{let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
const f2=x=>(x>=0?'+':'')+x.toFixed(2);
const okRod=(P,n)=>(P.c.rod||0)>=n&&taxa(P)>=75;

function decide(P){const c=P.cfg,s=P.s,R=P.rand;const nEf=Math.max(2,Math.round(c.n*(c.infraConta?1:1-c.infra/100)));
 const nf=Math.max(1,Math.round(.16*nEf)),nn=Math.max(1,Math.round(.44*nEf)),sd=(1-kap(c))*.9,b=bias(c);
 let dF=-.5+(c.usarDet?gauss(R)*Math.sqrt(.25/nf)*.6:gauss(R)*Math.sqrt(.25/nf+sd*sd/nf)+b);
 let dN=.25+gauss(R)*Math.sqrt(.25/nn+sd*sd/nn)+b;
 let geral=.44*dN+.16*dF+.4*gauss(R)*.1/Math.sqrt(nEf/20);
 if(c.infraConta&&c.infra>0){const k=c.infra/100*1.2;dF-=k;dN-=k;geral-=k}
 let r,why;
 if(!c.mesmoDataset){r='mid';why='o harness avisou: dataset ou rubrica diferentes da baseline; comparação inválida';P.count('aviso')}
 else if(c.calibrar&&kap(c)<.6){r='mid';why=`juiz reprovado na calibração (κ ${kap(c).toFixed(2)} < 0,6): trocar rubrica ou juiz antes de decidir`}
 else if(c.infraConta&&c.infra>=10&&R()<.3+c.infra/60){r='fail';why='timeouts contados como conteúdo: a GPU ocupada virou “modelo pior”';P.count('infraErr')}
 else if(!c.porCategoria){if(geral>.02){r='fail';why=`a média subiu (${f2(geral)}) e escondeu a regressão de fora de escopo: aprovou o merge`;P.count('regEsc')}else{r='mid';why='média estável: inconclusivo'}}
 else if(dF<-.2&&dN>.1){r='ok';why=`pegou as duas coisas: norma ${f2(dN)} e fora de escopo ${f2(dF)}`}
 else if(dF>=-.2){r='fail';why=`a regressão de fora de escopo passou despercebida (medido ${f2(dF)}${c.usarDet?'':', julgado pelo juiz'})`;P.count('regEsc')}
 else{r='mid';why=`regressão vista, mas a melhora em norma ficou no ruído (${f2(dN)}): dataset pequeno?`}
 s.ult={r,why,dF,dN,geral};s.notas=c.usarDet?c.n:2*c.n;
 P.send('agg','cmp',r,()=>{P.send('base','cmp','ok',null,{ring:true,r:4});P.send('cmp','dec',r,()=>{P.count('rod');if(r==='ok')P.count('dOk');P.win('rod',r);P.log('rodada',{r,dF,dN})})})}
function lote(P){const c=P.cfg,s=P.s;const infra=P.rand()<c.infra/100;
 P.send('ds','exec','ok',()=>P.send('exec','api',infra?'fail':'ok',()=>{
  const fim=()=>{s.itens+=10;if(s.itens>=c.n){s.itens=0;decide(P)}};
  if(infra&&!c.infraConta){P.flash('api','alert');P.count('timeouts');fim();return}
  let pend=0;const j=()=>{if(--pend<=0)P.send(c.usarDet?'det':'juiz','agg',infra?'fail':'ok',fim)};
  if(c.usarDet){pend++;P.send('api','det',infra?'fail':'ok',j)}
  pend++;P.send('api','juiz',infra?'fail':c.juizBom?'ok':'mid',()=>{if(c.calibrar)P.send('hum','juiz','mid',null,{ring:true,r:4});j()})}))}

const palco={
 nodes:[
  {id:'ds',label:'Dataset',x:.1,y:.16},{id:'exec',label:'Executor',x:.36,y:.16},{id:'api',label:'API',x:.62,y:.16},{id:'base',label:'Baseline',x:.88,y:.16},
  {id:'det',label:'Código',x:.36,y:.5},{id:'juiz',label:'Juiz',x:.62,y:.5},{id:'hum',label:'Humano',x:.88,y:.5},
  {id:'agg',label:'Resultado',x:.36,y:.84},{id:'cmp',label:'Compara',x:.62,y:.84},{id:'dec',label:'Decisão',x:.88,y:.84}],
 edges:[{from:'ds',to:'exec'},{from:'exec',to:'api'},{from:'api',to:'det',show:c=>c.usarDet},{from:'api',to:'juiz'},{from:'hum',to:'juiz',dash:true,show:c=>c.calibrar},
  {from:'det',to:'agg',show:c=>c.usarDet},{from:'juiz',to:'agg'},{from:'agg',to:'cmp'},{from:'base',to:'cmp',bend:-.12},{from:'cmp',to:'dec'}],
 defaults:{carga:90,n:50,porCategoria:true,usarDet:true,juizBom:true,temp0:true,calibrar:true,infra:0,infraConta:false,mesmoDataset:true},
 controls:[
  {type:'range',key:'carga',label:'Lotes de 10 itens por minuto',min:0,max:120,step:10},
  {type:'range',key:'n',label:'Itens no dataset',min:10,max:200,step:10},
  {type:'toggle',key:'porCategoria',label:'Comparação',onTxt:'por categoria',offTxt:'só a média'},
  {type:'toggle',key:'usarDet',label:'Escopo e JSON medidos por código'},
  {type:'toggle',key:'juizBom',label:'Juiz',onTxt:'outra família, justificativa antes da nota',offTxt:'mesma família, nota direta'},
  {type:'toggle',key:'temp0',label:'Juiz com temperatura 0 e JSON schema'},
  {type:'toggle',key:'calibrar',label:'Calibrar com rótulos humanos (κ ≥ 0,6)'},
  {type:'range',key:'infra',label:'Timeouts / 5xx',min:0,max:40,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'infraConta',label:'Falha de infra',onTxt:'conta contra o conteúdo',offTxt:'fora dos denominadores'},
  {type:'toggle',key:'mesmoDataset',label:'Mesmo dataset e rubrica da baseline'}],
 presets:[
  {label:'Harness do projeto',cfg:{}},
  {label:'Derrubar a visão por categoria',cfg:{porCategoria:false}},
  {label:'Juiz enviesado sem calibração',cfg:{juizBom:false,temp0:false,calibrar:false,usarDet:false}},
  {label:'GPU disputada (30% de 503)',cfg:{infra:30,infraConta:true}},
  {label:'Dataset trocado no meio',cfg:{mesmoDataset:false}},
  {label:'Dataset de 10 itens',cfg:{n:10}}],
 counters:[
  {key:'tC',label:'Decisões certas',get:P=>P.c.rod?taxa(P)+'%':'—',dep:['rod']},
  {key:'regEsc',label:'Regressão escondida',tone:'fail'},
  {key:'infraErr',label:'Infra como conteúdo',tone:'fail'},
  {key:'aviso',label:'Comparações inválidas',tone:'mid'},
  {key:'kC',label:'κ do juiz',get:P=>P.cfg.calibrar?kap(P.cfg).toFixed(2):'não medido',dep:['rod']},
  {key:'tempo',label:'Tempo do juiz',get:P=>'~'+Math.round(P.cfg.n*(P.cfg.usarDet?1:2)*20/60)+' min',dep:['rod']}],
 windows:[{key:'rod',label:'Últimas rodadas (v2 × v1)',size:8}],
 legend:[['ok','decisão certa'],['mid','inconclusiva / bloqueada'],['fail','decisão errada'],['mute','controle']],
 configNome:'evals/config + rubricas (simulação)',
 init(){return {itens:0,ult:null,notas:0}},
 tick(P){const c=P.cfg;if(c.carga>0)P.every('l',60/c.carga,()=>lote(P))},
 paint(P){const c=P.cfg,s=P.s,k=kap(c);
  P.node('ds',{st:c.mesmoDataset?'on':'alert',sub:c.n+' itens'});
  P.node('exec',{st:'on',sub:s.itens+'/'+c.n});
  P.node('api',{st:c.infra>=20?'alert':c.infra?'mid':'on',sub:c.infra?c.infra+'% 503':'respondendo'});
  P.node('base',{st:c.mesmoDataset?'on':'alert',sub:c.mesmoDataset?'F1 · mesmo hash':'hash diferente'});
  P.node('det',{st:c.usarDet?'on':'off',sub:c.usarDet?'escopo · hit@k':'desligado'});
  P.node('juiz',{st:c.juizBom?'on':'mid',sub:c.juizBom?'rubrica 1–3':'enviesado'});
  P.node('hum',{st:!c.calibrar?'off':k>=.6?'on':'alert',sub:c.calibrar?'κ '+k.toFixed(2):'sem rótulos'});
  P.node('agg',{st:'idle',sub:c.porCategoria?'por categoria':'só média'});
  P.node('cmp',{st:'on',sub:s.ult?'Δ fora '+f2(s.ult.dF):'—'});
  P.node('dec',{st:(P.c.regEsc||P.c.infraErr)?'alert':'idle',sub:s.ult?(s.ult.r==='ok'?'segura':s.ult.r==='mid'?'bloqueada':'errada'):'—'})},
 configText(c){return [
  '# evals: execução v2 (com RAG) × baseline v1 (simulação didática)',
  'dataset: evals/dataset.jsonl   # '+c.n+' itens',
  'baseline:',
  '  mesmo_dataset_e_rubrica: '+c.mesmoDataset,
  'metricas_por_codigo: '+(c.usarDet?'[taxa_erro_api, json_valido, fora_de_escopo, hit@k, mrr, latencia]':'[]'),
  'juiz:',
  '  modelo: '+(c.juizBom?'outra família (ex.: qwen3:14b avaliando outro modelo)':'mesma família do modelo avaliado'),
  '  rubricas: [correcao-v1.md, fidelidade-v1.md]',
  '  justificativa_antes_da_nota: '+c.juizBom,
  '  temperature: '+(c.temp0?'0':'0.8')+'   json_schema: '+c.temp0,
  'calibracao:',
  '  rotulos_humanos: '+(c.calibrar?'calibracao/rotulos.jsonl (~30)':'nenhum'),
  '  kappa_minimo: 0.6',
  'infra:',
  '  falhas_simuladas: '+c.infra+'%',
  '  contar_contra_conteudo: '+c.infraConta,
  'comparar:',
  '  por_categoria: '+c.porCategoria].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push('Verdade escondida da simulação: a v2 <b>melhora norma</b> (+0,25) e <b>piora fora de escopo</b> (−0,50), como na F2 do projeto.');
  if(s.ult)t.push(`Última rodada: <b>${s.ult.r==='ok'?'decisão certa':s.ult.r==='mid'?'inconclusiva/bloqueada':'decisão errada'}</b>, ${s.ult.why}.`);
  if(P.c.rod)t.push(`Decisões certas: <b>${taxa(P)}%</b> em ${P.c.rod} rodadas.`);
  t.push(`κ efetivo do juiz: ${kap(c).toFixed(2)}${bias(c)?' e viés de comprimento a favor da versão nova':''}.`);
  return t.join(' ')}
};

/* ---------- conteúdo migrado ---------- */
const CON=[
 ['Eval-driven development','Ciclo de mudança guiado por medição: baseline → mudança → nova medição → decisão.','Igual ao TDD, mas com métricas estatísticas no lugar de asserts. A baseline da F1 (sem RAG) foi gravada antes da F2, para a comparação ser justa: mesmo dataset, mesmo juiz, mesma rubrica.','Exame de sangue antes e depois do tratamento.','F1 × F2 com o mesmo juiz revelou a regressão de escopo.','Antes de qualquer mudança em prompt, modelo, retrieval ou limiar.'],
 ['Golden dataset','Conjunto curado de entradas com o comportamento esperado.','Precisa cobrir categorias e bordas, não só o caso feliz. Cada item tem id, categoria, fontes esperadas e, quando aplicável, ferramentas esperadas. Métricas por categoria mostram o que a média esconde. Dataset pequeno = ruído alto: 1 pergunta em 22 = 4,5 pontos percentuais.','Prova com questões de todos os capítulos.','evals/dataset.jsonl: 50 perguntas em 6 categorias.','Começa pequeno (50) e cresce com cada bug encontrado.'],
 ['Métricas determinísticas','Calculadas por código, sem LLM.','Taxa de JSON válido, schema, fora de escopo correto, hit@k por documento e artigo, latência p50/p95, tool certa. Baratas, reproduzíveis e sem viés. Priorize-as; use juiz só no que é subjetivo.','Régua em vez de opinião.','foraDeEscopo == esperado → acerto.','Sempre que o critério puder ser escrito como código.'],
 ['hit@k e MRR','hit@k: a fonte esperada aparece entre as k primeiras? MRR: média de 1/posição da primeira fonte certa.','hit@k diz se achou; MRR diz quão cedo. O projeto mede por documento e por artigo (mais rigoroso). Item sem fonte esperada sai do denominador.','Achar o livro × achar na primeira prateleira.','Fonte certa em 1º, 3º e ausente: MRR = (1 + 1/3 + 0) ÷ 3 = 0,44.','Para avaliar o retrieval separado da geração.'],
 ['LLM-as-judge','Usar um LLM para avaliar respostas segundo uma rubrica.','Escala curta (1–3) com descrição de cada nível, justificativa antes da nota, saída por JSON schema e temperatura 0. Vieses conhecidos: preferir respostas longas (verbosidade), preferir o próprio estilo (mesma família), posição (em comparações par a par). Por isso calibrar.','Corretor de redação com gabarito; antes de confiar, confira se corrige como o professor.','{"justificativa":"Cita corretamente que a espécie 031 é vedada...","nota":3}','Critérios subjetivos: correção, fidelidade, clareza.'],
 ['Kappa de Cohen','Concordância entre dois avaliadores descontando a concordância esperada por acaso.','κ = (pₒ − pₑ) ÷ (1 − pₑ). O ponderado quadrático pune mais discordâncias distantes (1 × 3) que vizinhas (2 × 3), adequado a escalas ordinais. Regra do projeto: κ &lt; 0,6 → nova rubrica ou outro juiz.','Dois juízes que dão sempre “2” concordam 100% sem discriminar nada.','Concordância 90% com κ ≈ 0: tudo acaso.','Antes de usar as notas do juiz para decidir.'],
 ['Falha de infraestrutura × de conteúdo','Timeout e 5xx não dizem nada sobre a qualidade da resposta.','No harness, sem resposta HTTP ou 5xx: métricas de conteúdo ficam nulas e saem dos denominadores; a falha conta em taxa_erro_api e na latência. 4xx e fora do schema contam contra o conteúdo.','Prova não entregue porque a sala alagou não é nota zero.','A primeira execução da F2 teve 22% de 503 por disputa de VRAM e foi descartada.','Sempre: senão uma GPU ocupada parece um prompt ruim.'],
 ['Reprodutibilidade e regressão','Saber exatamente o que foi medido e comparar só o comparável.','Cada resultado grava modelos, versão e sha256 das rubricas, sha256 do dataset (fins de linha normalizados), commit e se o repositório estava sujo. A comparação avisa quando dataset, juiz, k ou rubrica diferem; reporta delta por métrica e categoria e os itens que pioraram.','Exame no mesmo laboratório, com o mesmo método.','fora_de_escopo 75% → 25% PIOROU; itens FES-01, FES-03…','Toda execução; eval de regressão no PR que muda prompt ou modelo.']];
const QUIZ=[
 ['Fonte certa nas posições 1, 2 e ausente em três perguntas. MRR?',['0,50','0,67','0,83','1,00'],0,'(1 + 1/2 + 0) ÷ 3 = 0,5.'],
 ['Juiz e humano concordam em 90%, mas o juiz deu “2” para quase tudo. O que o kappa mostra?',['Kappa alto','Kappa baixo: a concordância é quase toda por acaso','Kappa negativo sempre','Nada'],1,'Kappa desconta a concordância esperada pelas distribuições.'],
 ['30% das chamadas deram timeout. A taxa de JSON válido deve:',['Cair 30%','Ignorar essas chamadas no denominador','Ser zero','Contar timeout como JSON inválido'],1,'Infraestrutura não é conteúdo; conta em taxa_erro_api.'],
 ['Por que justificativa antes da nota na rubrica?',['Estética','O modelo gera a nota condicionada ao raciocínio, o que costuma deixá-la mais consistente','Exigência do Ollama','Economizar tokens'],1,'Geração é sequencial: a nota vem depois do argumento.'],
 ['A eval mostrou correção em cálculo 1,50 → 1,00 com RAG. Conclusão correta?',['RAG piorou o modelo','Cálculo depende do motor e das tools, não de RAG','Trocar o juiz','Aumentar topK'],1,'Fases F4 e F6b.']];
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

window.TEMA={
id:'evals',titulo:'Evals e LLM-as-judge',curto:'Evals e juiz',alvo:4,
premissa:'Nível assumido: intermediário para avançado. Migra o lab de Evals do projeto pessoal Assistente Consignado (normas públicas do INSS). No palco, cada rodada compara a v2 (com RAG) contra a baseline v1; a “verdade escondida” e o ruído são simulados, os números F1 × F2 citados foram medidos no projeto.',
palco,
inicio:{titulo:'Sem eval, toda mudança é opinião',
 lead:'Eval é o teste automatizado de um sistema probabilístico: mede antes e depois, no mesmo dataset, e mostra onde melhorou e onde piorou. Métricas por código para o que dá para medir com código; um LLM juiz com rubrica, calibrado contra humanos, para o que é subjetivo.',
 pontos:[['Por que existe','Testes unitários verificam o código, não a qualidade das respostas. Prompt, modelo, chunking e limiares mudam o comportamento de formas que só aparecem medindo.'],
  ['Que problema resolve','Regressões silenciosas (fora de escopo de 75% para 25%), escolha de modelo por impressão, juiz enviesado e falhas de infraestrutura confundidas com qualidade.'],
  ['Onde se usa','Antes de trocar modelo, prompt, retrieval ou parâmetro, e como regressão no CI quando possível.'],
  ['O palco','Dataset → executor → API; respostas medidas por código e pelo juiz (calibrado por humanos) → resultado → comparação com a baseline → decisão de merge.']]},
labIntro:'Mexa nos controles e acompanhe as rodadas: cada uma é uma execução completa da eval comparada com a baseline. Abaixo, as três bancadas do lab anterior: hit@k/MRR, kappa e infra × conteúdo.',

context:[
 {titulo:'A eval do projeto',cfg:{},texto:'Dataset de 50 itens, métricas por código para escopo e JSON, juiz de outra família com rubrica e temperatura 0, calibrado contra rótulos humanos, comparação por categoria. A eval pega a melhora em norma e a regressão de fora de escopo.',olhe:'a janela de rodadas ficando azul e o Compara mostrando Δ fora negativo.',foco:['det','juiz','cmp']},
 {titulo:'Só a média',cfg:{porCategoria:false},texto:'A média geral subiu (82% → 86% no projeto) enquanto fora de escopo despencou. Olhando só a média, a eval aprova o merge.',olhe:'rodadas vermelhas e o contador “Regressão escondida”.',foco:['agg','dec']},
 {titulo:'Juiz enviesado, sem calibração',cfg:{juizBom:false,temp0:false,calibrar:false,usarDet:false},texto:'Juiz da mesma família, nota sem justificativa, temperatura alta, tudo julgado por ele. Ele gosta das respostas mais longas da v2 e infla as notas: a regressão some.',olhe:'o Juiz em violeta e decisões erradas.',foco:['juiz']},
 {titulo:'Calibrar mostra o problema',cfg:{juizBom:false,temp0:false,calibrar:true,usarDet:false},texto:'Com ~30 rótulos humanos, o kappa do juiz fica abaixo de 0,6. A regra do projeto bloqueia a decisão até trocar a rubrica ou o juiz.',olhe:'o nó Humano vermelho, κ < 0,6 e rodadas violeta (bloqueadas).',foco:['hum','juiz']},
 {titulo:'GPU disputada',cfg:{infra:30,infraConta:true},texto:'30% de 503 por disputa de VRAM. Contando timeouts contra o conteúdo, a v2 parece pior em tudo. Foi o que aconteceu na primeira execução da F2, descartada.',olhe:'a API vermelha e o contador “Infra como conteúdo”.',foco:['api','exec']},
 {titulo:'Infra fora dos denominadores',cfg:{infra:30,infraConta:false},texto:'Do jeito do harness: falha de infra conta em taxa_erro_api e sai dos denominadores. A comparação volta a refletir o conteúdo, com menos itens.',olhe:'rodadas azuis apesar dos tokens vermelhos na API.',foco:['api','agg']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Componentes',`<ul>${[['Dataset','evals/dataset.jsonl: 50 perguntas em 6 categorias (22 norma, 4 taxa, 4 cálculo, 6 elegibilidade, 8 fora de escopo, 6 ambíguas), com fontes esperadas.'],['Executor','uv run evals run: chama POST /perguntas em série e grava tudo em JSON com config, hashes e commit.'],['Métricas determinísticas','Erro de API, JSON e schema válidos, acurácia de fora de escopo, hit@k, latência p50/p95, tool certa.'],['LLM-as-judge','qwen3:14b avalia correção e fidelidade de 1 a 3, com justificativa antes da nota, JSON schema e temperatura 0.'],['Rubricas versionadas','correcao-v1.md e fidelidade-v1.md, com sha256 gravado em cada execução.'],['Calibração','Rótulos humanos em ~30 itens; kappa de Cohen e kappa ponderado. Abaixo de 0,6, troca a rubrica ou o juiz.'],['Comparação','evals comparar a.json b.json: deltas por métrica e categoria, itens que pioraram e avisos de incompatibilidade.']].map(x=>`<li><b>${x[0]}.</b> ${x[1]}</li>`).join('')}</ul>`],
  ['No projeto (Assistente Consignado)','<p>Harness Python isolado em <code>evals/harness/</code>, 70 testes pytest sem rede. Foi ele que mostrou a regressão de escopo da F2.</p><ul><li>Projeto Python isolado (uv, Python 3.12, pydantic v2, httpx, ruff, pytest); nenhum código Java alterado.</li><li>Sem framework de evals (promptfoo, Ragas): código próprio com 2 dependências.</li><li>Comandos: <code>uv run evals run</code>, <code>evals comparar</code>, <code>evals calibrar</code>, <code>evals reavaliar</code>.</li><li>hit@k por token canônico: “Lei 10.820/2003” casa “Lei 10.820/2003, art. 6º”; “Resolução” sozinha não casa.</li><li>Fidelidade v1 julga só nomes de fontes (a API não expõe os trechos); fidelidade ao contexto fica para a F3b.</li><li>F6b adicionou ferramentas_esperadas, taxa_tool_certa e dataset-tools.jsonl (10 itens), lendo o cabeçalho X-Ferramentas-Usadas.</li><li>Avaliação de retrieval separada em Java: AvaliacaoRetrievalTest, opt-in, nunca no CI.</li></ul><p class="muted">Arquivos: evals/harness/, evals/dataset.jsonl, evals/dataset-tools.jsonl, rubricas/correcao-v1.md, rubricas/fidelidade-v1.md, calibracao/rotulos-exemplo.jsonl, docs/ai/work/f3a-evals/f2-vs-f1.md.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto: seis cenas.</li><li>Passos: uma execução de eval.</li><li>Lab: bancadas de hit@k e kappa.</li><li>Cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Teste unitário × eval','Teste unitário: o código faz o que deveria (determinístico, no CI). Eval: o sistema responde bem (estatístico, com modelo real, fora do CI).'],
  ['Concordância simples × kappa','Dois juízes que dão sempre “2” concordam 100% sem discriminar nada; o kappa revela isso.'],
  ['Correção × fidelidade','Correção: a resposta está certa? Fidelidade: está apoiada nas fontes? Pode ser certa e infiel (acertou de memória).']]}],

passosCfg:{},
passos:[
 {titulo:'Uma execução de eval',passos:fl([
  ['Valida o dataset','pydantic: erros por linha, ids únicos. sha256 com fim de linha normalizado.','{"id":"NOR-07","categoria":"norma","pergunta":"Auxílio por incapacidade pode consignar?",\n "fontes_esperadas":["in-138-2022#anexo-ii"]}'],
  ['Chama a API em série','Uma pergunta por vez (GPU dividida entre chat e juiz), timeout configurável.','uv run evals run --rotulo f2-rag --base-url http://localhost:8080'],
  ['Métricas determinísticas','JSON e schema válidos, fora de escopo correto, hit@k por token canônico (documento e artigo), latência.','def hit_at_k(esperadas, obtidas, k):\n    return any(canon(e) in map(canon, obtidas[:k]) for e in esperadas)'],
  ['Juiz avalia','Rubrica de correção e de fidelidade, escala 1–3, justificativa antes da nota, JSON schema, uma nova tentativa se o JSON vier inválido.','{"justificativa":"Cita corretamente que a espécie 031 é vedada...","nota":3}'],
  ['Calibra com humanos','~30 itens rotulados; κ e κ ponderado. Abaixo de 0,6: rubrica v2 ou outro juiz.','uv run evals calibrar calibracao/rotulos.jsonl\n→ kappa=0.71  kappa_quadratico=0.78'],
  ['Agrega e grava','Geral e por categoria; infra fora dos denominadores; distribuição das notas; config completa no JSON.','evals/resultados/<timestamp>-<rotulo>.json'],
  ['Compara','Delta por métrica respeitando o sentido (latência menor é melhor), itens que pioraram com o motivo, avisos.','fora_de_escopo   75% → 25%   PIOROU\nnota_correcao    1,42 → 1,60 MELHOROU\n⚠ itens que pioraram: FES-01, FES-03, FES-04, FES-05 ...']],
  [{foco:['ds']},{foco:['exec','api'],caminho:['ds','exec','api']},{foco:['det'],caminho:['api','det']},{foco:['juiz'],caminho:['api','juiz']},{foco:['hum','juiz'],caminho:['hum','juiz'],tipo:'mid'},{foco:['agg'],caminho:['juiz','agg']},{foco:['cmp','base','dec'],caminho:['agg','cmp','dec']}])}],

cenarios:[
 Q('Comparando só a média geral, a eval da v2 (norma melhor, fora de escopo pior) recomenda:',['Bloquear o merge','Aprovar: a média subiu','Nada','Inconclusivo sempre'],1,
  'Norma pesa 44% do dataset; fora de escopo 16%. A média sobe e a regressão some.',
  {titulo:'Só a média',situacao:'Comparação só pela média geral.',skill:'categoria',setup:{porCategoria:false},rotulo:'só média',
   ate:P=>(P.c.rod||0)>=4,tempo:24,resultado:P=>`${P.c.regEsc||0} de ${P.c.rod||0} rodadas aprovaram com a regressão escondida.`,
   erros:['Reportar só um número por execução.']}),
 Q('Juiz da mesma família, sem justificativa, temperatura alta, julgando tudo e sem calibração. O que acontece?',['Mede bem','O viés a favor de respostas longas esconde a regressão em parte das rodadas','Bloqueia tudo','Fica igual ao código'],1,
  'Sem calibração ninguém vê o viés; o juiz infla a versão nova.',
  {titulo:'Juiz enviesado',situacao:'Juiz ruim, sem calibrar, sem métricas por código.',skill:'juiz',setup:{juizBom:false,temp0:false,calibrar:false,usarDet:false},rotulo:'juiz enviesado',
   ate:P=>(P.c.rod||0)>=5,tempo:24,resultado:P=>`Decisões certas: ${taxa(P)}% (${P.c.regEsc||0} regressões escondidas).`,
   erros:['Usar o mesmo modelo como juiz de si mesmo.','Confiar em nota sem justificativa.']}),
 Q('Mesmo juiz ruim, mas agora calibrado com rótulos humanos. O que muda?',['Nada','A calibração mostra κ < 0,6 e bloqueia a decisão até trocar rubrica/juiz','O juiz melhora sozinho','Aprova tudo'],1,
  'Calibrar não conserta o juiz: revela que ele não serve.',
  {titulo:'Calibrar revela',situacao:'Juiz ruim com calibração ligada.',skill:'juiz',setup:{juizBom:false,temp0:false,calibrar:true,usarDet:false},rotulo:'calibrado',
   ate:P=>(P.c.rod||0)>=3,tempo:24,resultado:P=>`${P.c.rod-(P.c.dOk||0)-(P.c.regEsc||0)} rodada(s) bloqueadas por κ ${kap(P.cfg).toFixed(2)}.`,
   erros:['Ajustar o limiar de κ para “passar”.']}),
 Q('30% de 503, contados contra o conteúdo. A v2 parece…',['Igual','Pior em tudo, por causa da GPU','Melhor','Inconclusiva'],1,
  'Timeouts não são respostas ruins. Saem dos denominadores e vão para taxa_erro_api.',
  {titulo:'GPU disputada',situacao:'30% de falhas de infra contadas como conteúdo.',skill:'infra',setup:{infra:30,infraConta:true},rotulo:'503 como conteúdo',
   ate:P=>(P.c.rod||0)>=4,tempo:24,resultado:P=>`${P.c.infraErr||0} decisão(ões) erradas por infra em ${P.c.rod||0}.`,
   erros:['Rodar chat e juiz na mesma GPU em paralelo.','Não registrar taxa_erro_api.']}),
 Q('A baseline foi gerada com outro dataset (sha256 diferente). O harness…',['Compara normalmente','Avisa; a comparação não vale','Corrige sozinho','Apaga a baseline'],1,
  'Comparar execuções com dataset ou rubrica diferentes não mede a mudança.',
  {titulo:'Dataset trocado',situacao:'Dataset e rubrica diferentes da baseline.',skill:'dataset',setup:{mesmoDataset:false},rotulo:'sha256 diferente',
   ate:P=>(P.c.aviso||0)>=3,tempo:24,resultado:P=>`${P.c.aviso||0} comparações inválidas.`,
   erros:['Ignorar o aviso porque “o dataset só cresceu um pouco”.']}),
 Q('Dataset de 10 itens por categoria proporcional. A decisão fica…',['Igual à de 50','Mais instável: poucas perguntas por categoria, muito ruído','Mais precisa','Impossível'],1,
  'Com 2 itens de fora de escopo e 4 de norma, uma pergunta muda tudo.',
  {titulo:'Dataset minúsculo',situacao:'10 itens no dataset.',skill:'dataset',setup:{n:10},rotulo:'10 itens',
   ate:P=>(P.c.rod||0)>=8,tempo:24,resultado:P=>`Decisões certas: ${taxa(P)}% em ${P.c.rod||0} rodadas.`,
   erros:['Concluir com 5 perguntas.']})],

skills:[
 {id:'metricas',nome:'Métricas por código, hit@k e MRR',curto:'Métricas',
  main:Q('Tudo julgado por um juiz ruim, sem métricas por código. A regressão de escopo aparece?',['Sempre','Às vezes: o viés do juiz a esconde','Nunca'],1,'Escopo é critério objetivo: mede-se por código.',
   {setup:{usarDet:false,juizBom:false,calibrar:false},rotulo:'tudo no juiz',ate:P=>(P.c.rod||0)>=4,tempo:24,resultado:P=>`Decisões certas: ${taxa(P)}%.`}),
  nar:Q('Fonte certa em 1º, 3º e ausente. MRR?',['0,44','0,67','1,00'],0,'(1 + 1/3 + 0) ÷ 3.'),
  devil:Q('Juiz é mais “inteligente”; use para tudo. Concorda?',['Sim','Não: código é barato, reprodutível e sem viés; juiz só no subjetivo','Sim, com temperatura 0'],1,'Priorize métricas determinísticas.'),
  explica:'Por código: taxa_erro_api, JSON/schema, fora de escopo, <b>hit@k</b> (achou?) e <b>MRR</b> (quão cedo?) por documento e artigo, latência p50/p95, tool certa. Juiz só para correção e fidelidade.',
  reteste:Q('hit@3 = 1,0 e MRR = 0,5 significam…',['Achou sempre, em média na 2ª posição','Nunca achou','Achou sempre em 1º'],0,'MRR baixa com posição.'),
  tarefa:{texto:'Mantendo o <b>juiz enviesado e sem calibração</b>, faça <b>4 rodadas</b> com <b>≥ 75%</b> de decisões certas.',setup:{usarDet:false,juizBom:false,temp0:false,calibrar:false},restricao:c=>!c.juizBom&&!c.calibrar,
   check:P=>okRod(P,4),dica:'Meça escopo e JSON por código e reinicie o palco.',ok:'O objetivo vai para o código; o juiz fica com o subjetivo.'}},
 {id:'categoria',nome:'Comparação por categoria',curto:'Categoria',
  main:Q('Só a média: o que a eval recomenda?',['Bloquear','Aprovar com a regressão escondida','Inconclusivo'],1,'A média esconde.',
   {setup:{porCategoria:false},rotulo:'só média',ate:P=>(P.c.rod||0)>=3,tempo:24,resultado:P=>`${P.c.regEsc||0} regressões escondidas.`}),
  nar:Q('Média subiu 82% → 86% e fora de escopo caiu para 25%. A v2 é melhor?',['Sim','Não sem olhar por categoria','Sim, se for mais rápida'],1,'Regressão por categoria.'),
  devil:Q('Com média subindo, a categoria que piorou é “detalhe”. Concorda?',['Sim','Não: fora de escopo é risco (responder o que não deve); pesa mais que a média','Depende'],1,'Categoria de risco vale mais.'),
  explica:'Reporte <b>por categoria</b> e liste os <b>itens que pioraram</b>. Uma melhora global pode esconder regressão em categoria pequena e crítica.',
  reteste:Q('Por que fora de escopo pesa pouco na média?',['É fácil','Tem só 8 de 50 itens','O juiz ignora'],1,'16% do dataset.'),
  tarefa:{texto:'Faça <b>4 rodadas</b> com <b>≥ 75%</b> de decisões certas.',setup:{porCategoria:false},
   check:P=>okRod(P,4),dica:'Ligue a comparação por categoria e reinicie.',ok:'A regressão aparece.'}},
 {id:'juiz',nome:'LLM-as-judge e vieses',curto:'Juiz',
  main:Q('Juiz ruim, calibrado. O que acontece com as decisões?',['Aprovadas','Bloqueadas por κ < 0,6','Melhores'],1,'Calibrar revela.',
   {setup:{juizBom:false,temp0:false,calibrar:true,usarDet:false},rotulo:'juiz reprovado',ate:P=>(P.c.rod||0)>=2,tempo:12,resultado:P=>`κ ${kap(P.cfg).toFixed(2)}.`}),
  nar:Q('Concordância 90%, juiz dá “2” para quase tudo. Kappa?',['Alto','Baixo','Negativo sempre'],1,'Concordância por acaso.'),
  devil:Q('O juiz pode ser o mesmo modelo avaliado: é o mais barato. Concorda?',['Sim','Não: tende a preferir o próprio estilo; use outra família e calibre','Só com rubrica'],1,'Viés de autopreferência.'),
  explica:'Juiz: rubrica curta (1–3), <b>justificativa antes da nota</b>, <b>JSON schema</b>, <b>temperatura 0</b>, de preferência de <b>outra família</b>. Vieses: verbosidade, autopreferência, posição. <b>Calibre</b> com ~30 rótulos humanos (κ ≥ 0,6).',
  reteste:Q('Por que justificativa antes da nota?',['Estética','A nota sai condicionada ao raciocínio','Economia'],1,'Geração sequencial.'),
  tarefa:{texto:'Com a <b>calibração ligada</b> e o juiz julgando tudo, faça <b>4 rodadas</b> com <b>≥ 75%</b> de decisões certas.',setup:{juizBom:false,temp0:false,calibrar:true,usarDet:false},restricao:c=>c.calibrar,
   check:P=>okRod(P,4),dica:'Troque o juiz (outra família, justificativa antes da nota) e use temperatura 0. Reinicie.',ok:'Juiz aprovado na calibração.'}},
 {id:'infra',nome:'Infra × conteúdo',curto:'Infra',
  main:Q('30% de 503 contados como conteúdo. A v2 parece…',['Igual','Pior','Melhor'],1,'GPU ocupada vira modelo ruim.',
   {setup:{infra:30,infraConta:true},rotulo:'503',ate:P=>(P.c.infraErr||0)>=1,tempo:24,resultado:P=>`${P.c.infraErr||0} decisões erradas por infra.`}),
  nar:Q('Onde conta um timeout?',['JSON inválido','taxa_erro_api e latência','Nota 1 do juiz'],1,'Fora dos denominadores de conteúdo.'),
  devil:Q('Se a API deu 503, o sistema está ruim: deveria contar contra. Concorda?',['Sim','Conta, mas como disponibilidade (taxa_erro_api), não como qualidade de resposta','Não conta nada'],1,'Separe as perguntas: está no ar? responde bem?'),
  explica:'Sem resposta HTTP ou 5xx: métricas de conteúdo ficam nulas e saem dos denominadores; a falha entra em <b>taxa_erro_api</b>. 4xx e fora do schema contam contra o conteúdo. Execução com muita falha de infra: descarte e rode de novo.',
  reteste:Q('A API devolveu 400 por JSON fora do schema. Conta contra o conteúdo?',['Sim','Não'],0,'4xx e schema são conteúdo.'),
  tarefa:{texto:'Com <b>30% de 503</b>, faça <b>4 rodadas</b> com <b>≥ 75%</b> de decisões certas.',setup:{infra:30,infraConta:true},restricao:c=>c.infra>=30,
   check:P=>okRod(P,4)&&!(P.c.infraErr),dica:'Tire a falha de infra dos denominadores e reinicie.',ok:'Infra medida à parte.'}},
 {id:'dataset',nome:'Dataset e comparabilidade',curto:'Dataset',
  main:Q('Baseline com outro dataset. O que o harness faz?',['Compara','Avisa: comparação inválida','Corrige'],1,'sha256 diferente.',
   {setup:{mesmoDataset:false},rotulo:'sha256 diferente',ate:P=>(P.c.aviso||0)>=2,tempo:12,resultado:P=>`${P.c.aviso||0} avisos.`}),
  nar:Q('Em 22 perguntas de norma, uma pergunta vale…',['1 ponto percentual','~4,5 pontos percentuais','10 pontos'],1,'1/22.'),
  devil:Q('Dataset de 10 perguntas basta para decidir troca de modelo. Concorda?',['Sim','Não: ruído alto; cubra categorias e bordas e cresça com cada bug','Sim, com juiz bom'],1,'Tamanho e cobertura.'),
  explica:'Dataset cobre <b>categorias e bordas</b>, cresce com cada bug. Toda execução grava <b>sha256</b> de dataset e rubricas, modelos e commit; a comparação <b>avisa</b> quando algo difere. Poucos itens por categoria = ruído.',
  reteste:Q('Rubrica mudou de v1 para v2. Comparar com a baseline antiga…',['Vale','Não vale: rode a baseline de novo com a v2 (evals reavaliar)','Vale se o κ for igual'],1,'Mesmo juiz, mesma rubrica.'),
  tarefa:{texto:'Partindo de um dataset de 10 itens e trocado, faça <b>6 rodadas</b> com <b>≥ 75%</b> de decisões certas e o dataset com <b>≥ 50 itens</b>.',setup:{n:10,mesmoDataset:false},
   check:P=>okRod(P,6)&&P.cfg.n>=50,dica:'Use o mesmo dataset da baseline e aumente para 50+. Reinicie.',ok:'Comparável e com sinal.'}}],

diagnostico:[
 Q('Fonte certa em 1º e ausente em outra pergunta. MRR?',['0,5','1','0,25','Não sei'],0,'',{skill:'metricas'}),
 Q('A média da eval subiu. Antes de aprovar você…',['Aprova','Olha por categoria','Roda o juiz de novo','Não sei'],1,'',{skill:'categoria'}),
 Q('Para confiar nas notas de um juiz LLM, você…',['Usa temperatura alta','Calibra com rótulos humanos (kappa)','Aumenta a escala para 1–10','Não sei'],1,'',{skill:'juiz'}),
 Q('Um timeout na eval deve contar como…',['Resposta errada','Falha de infra, fora do denominador de conteúdo','JSON inválido','Não sei'],1,'',{skill:'infra'}),
 Q('Comparar execuções com rubricas diferentes…',['É válido','Invalida a comparação','Melhora a precisão','Não sei'],1,'',{skill:'dataset'})],

final:{pergunta:Q('Palco: só média, juiz enviesado sem calibrar, 30% de 503 contados como conteúdo, dataset trocado de 10 itens. O que você corrige <b>primeiro</b>?',['O juiz','A comparabilidade (mesmo dataset/rubrica) e a infra fora do conteúdo, depois categoria, métricas por código e juiz calibrado','Só a categoria','Aumentar o dataset'],1,'Primeiro garantir que a medição mede a mudança; depois a leitura certa; depois o juiz.',
  {setup:{porCategoria:false,juizBom:false,temp0:false,calibrar:false,usarDet:false,infra:30,infraConta:true,mesmoDataset:false,n:10},rotulo:'eval em pane',tempo:5}),
 tarefa:{texto:'Recupere: <b>6 rodadas</b> com <b>≥ 75%</b> de decisões certas, com <b>30% de 503</b>, juiz <b>calibrado</b> e dataset <b>≥ 50</b>.',
  setup:{porCategoria:false,juizBom:false,temp0:false,calibrar:false,usarDet:false,infra:30,infraConta:true,mesmoDataset:false,n:10},restricao:c=>c.infra>=30,
  check:P=>okRod(P,6)&&P.cfg.calibrar&&P.cfg.n>=50,dica:'Preset “Harness do projeto” com infra 30%. Reinicie.',ok:'Eval confiável: mede a mudança, não o ruído.'}},

casos:[
 {tipo:'grupo',titulo:'Cases',blocos:[{tipo:'acordeao',intro:'Case 2 é do projeto pessoal (real); 1 e 3 são hipotéticos.',itens:[
  ['Case 1 · Trocar de modelo no chatbot (hipotético)','<p><b>Contexto.</b> Time quer trocar o modelo por um mais barato. <b>Problema.</b> “Parece bom” em 5 perguntas. <b>Objetivo.</b> Decidir com dados.</p><ol><li>Rodar a eval atual como baseline.</li><li>Trocar o modelo e rodar de novo.</li><li>Comparar por categoria.</li><li>Decidir pelo custo × perda aceitável.</li></ol><p><b>Resultado.</b> Decisão documentada; reversível. <b>Aprendizado.</b> Baseline primeiro.</p>'],
  ['Case 2 · A regressão de escopo da F2 (projeto real)','<p><b>Contexto.</b> RAG entrou e a correção em normas quase dobrou. <b>Problema.</b> Fora de escopo caiu de 75% para 25%. <b>Objetivo.</b> Achar a causa antes do merge.</p><ol><li>Comparar F1 × F2 com o mesmo juiz e dataset.</li><li>Ler itens que pioraram: “não encontrei” com foraDeEscopo=false.</li><li>Hipótese de ordem no prompt.</li><li>v3 + prioridade de escopo no service.</li><li>Remedir (pendente).</li></ol><p><b>Resultado.</b> Regressão pega antes de chegar à main. <b>Aprendizado.</b> Eval por categoria separa melhora real de média enganosa.</p>'],
  ['Case 3 · Eval contínua em produção (hipotético)','<p><b>Contexto.</b> Assistente com milhares de conversas por dia. <b>Problema.</b> Dataset estático não acompanha o que os usuários perguntam. <b>Restrições.</b> Privacidade, custo do juiz.</p><ol><li>Amostrar conversas anonimizadas.</li><li>Rotular uma parte com humanos; incorporar ao dataset.</li><li>Juiz calibrado roda numa amostra diária.</li><li>Alertas quando uma categoria cai.</li><li>Eval de regressão no CI com modelo barato ou respostas gravadas.</li></ol><p><b>Alternativas.</b> Só feedback de usuário (enviesado e raro). <b>Aprendizado.</b> Dataset é produto vivo.</p>']]}]},
 {tipo:'grupo',titulo:'Números e decisões do projeto',blocos:[
  {tipo:'tabela',titulo:'F1 (sem RAG) × F2 (com RAG), 50 perguntas',head:['Métrica','F1','F2'],rows:[['Erro de API','0%','0%'],['Escopo certo','82%','86%'],['hit@k documento / artigo','0 / 0','0,65 / 0,50'],['Correção (1–3)','1,42','1,60'],['Fidelidade (1–3)','1,58','2,06'],['Latência p50 / p95','6,9 s / 8,4 s','9,8 s / 11,1 s']]},
  {tipo:'tabela',titulo:'Por categoria',head:['Categoria','Correção F1 → F2','hit@k doc F2'],rows:[['norma (22)','1,18 → 2,09','0,77'],['fora_de_escopo (8)','escopo 75% → 25%','—'],['elegibilidade (6)','1,33 → 1,17','0,67'],['cálculo (4)','1,50 → 1,00','0']],nota:'Juiz ainda não calibrado: as notas servem para comparar execuções com o mesmo juiz e rubrica.'},
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Em vez de','Por quê'],rows:[['Código próprio','promptfoo, Ragas','Poucas dependências, controle total das métricas e do tratamento de infra.'],['Execução sequencial','paralela','GPU de 8 GB dividida entre chat e juiz.'],['Juiz qwen3:14b','mesmo modelo do chat','Maior; risco de mesma família registrado; calibrar.'],['Escala 1–3','1–10','Modelos pequenos não distinguem bem 10 níveis; 3 níveis concordam mais.']]},
  {tipo:'lista',titulo:'Lições',itens:['Média geral subiu (82% → 86% de escopo) enquanto fora de escopo caiu para 25%: olhe sempre por categoria.','~20 s por nota com o 14b parcialmente em CPU: 50 itens × 2 rubricas ≈ 30–40 min.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparação',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['Juiz sem calibração','As notas podem medir o estilo, não a qualidade.','alto'],['Comparar com dataset ou rubrica diferentes','O harness avisa; ignorar invalida a comparação.','alto'],['Olhar só a média','Esconde regressões por categoria.','alto'],['Infra como conteúdo','GPU ocupada vira “modelo ruim”.','médio'],['Dataset com fontes inalcançáveis','O v0 espera fontes fora de vigor (MPV/ADC), que o retrieval exclui por desenho.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Juiz local','Custo zero, privacidade','Lento e de qualidade limitada'],['Juiz de outra família','Menos viés','Outro modelo para operar'],['Dataset pequeno','Rápido','Ruído alto: 1 pergunta = 4,5 pontos percentuais em 22']]},
  {tipo:'tabela',titulo:'Formas de avaliar',head:['','Métrica por código','LLM-as-judge','Humano'],rows:[['Custo','Mínimo','Médio','Alto'],['Reprodutível','Sim','Quase (temp 0)','Não'],['Critério subjetivo','Não','Sim','Sim'],['Viés','Nenhum','Comprimento, estilo, família','Cansaço, opinião'],['Uso no projeto','hit@k, escopo, JSON, latência','correção, fidelidade','calibração']]}]},
 {tipo:'grupo',titulo:'Quiz, prática e modos',blocos:[
  {tipo:'revelar',titulo:'Quiz do lab anterior',itens:QUIZ.map(r=>({q:r[0],partes:[['Resposta.',r[1][r[2]]],['Por quê.',r[3],'mid']]}))},
  {tipo:'revelar',titulo:'Arquiteto',itens:[{q:'Monte uma rubrica de 1 a 3 para “explicação fiel ao trace do motor” (F4c).',partes:[['Uma resposta possível.','3: todos os motivos citados estão no trace e nenhum foi inventado; números iguais aos do trace. 2: motivos corretos mas incompletos, ou paráfrase imprecisa sem mudar o sentido. 1: inventa motivo, número ou contradiz a decisão. Justificativa antes da nota e calibração com 30 rótulos.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: mostre como o kappa ponderado quadrático é calculado matriz por matriz com 6 itens.','Falhas: introduza um juiz que prefere respostas longas e mostre como isso distorce a comparação F1 × F2.','Arquiteto: desenhe uma eval para o chat que explica decisões do motor (F4c), com métricas e rubricas.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Dataset · métricas por código'],['Dependentes','hit@k e MRR · LLM-as-judge · rubricas · comparação por categoria'],['Avançados','Calibração com kappa · eval contínua · eval de agentes e tools · regressão no CI'],['Labs relacionados','Prompt e contexto · RAG · Saída estruturada']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Baseline','Medição de referência antes da mudança.'],['hit@k','Fonte certa entre as k primeiras.'],['MRR','Média do inverso da posição da primeira fonte certa.'],['Kappa','Concordância corrigida pelo acaso.'],['Rubrica','Critério escrito de avaliação por nível.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://arxiv.org/abs/2306.05685">Zheng et al. — Judging LLM-as-a-Judge</a>','<a href="https://docs.ollama.com/capabilities/structured-outputs">Ollama — Structured outputs</a>','<a href="https://scikit-learn.org/stable/modules/generated/sklearn.metrics.cohen_kappa_score.html">scikit-learn — cohen_kappa_score</a>','<a href="https://docs.astral.sh/uv/">uv — documentação</a>']}]
};

/* ---------- Lab livre: as três bancadas do lab anterior ---------- */
window.TEMA.labExtra=function(box,{el,H}){
 const btn=(t,on,pressed)=>el('button',{class:'seg'+(pressed?' on':''),style:'min-width:44px',on:{click:on}},t);
 const rng=(lab,min,max,v,on)=>{const val=el('b',null,String(v));const i=el('input',{type:'range',min,max,value:v,style:'width:100%','aria-label':lab});i.addEventListener('input',()=>{val.textContent=i.value;on(+i.value)});return el('label',{class:'stack'},el('span',null,lab+' ',val),i)};
 /* 1. hit@k / MRR */
 const QS=[['Prazo máximo do INSS?',[1,0,0,0,0]],['Margem do BPC?',[0,0,1,0,0]],['Teto de juros?',[0,1,0,0,0]],['Bloqueio inicial?',[0,0,0,0,0]],['Espécie 031?',[0,0,0,1,0]]];let K=3;
 const grid=el('div',{class:'stack'}),m1=H('p',null,'');
 const r1=()=>{grid.replaceChildren(...QS.map(q=>el('div',{class:'stack'},H('span',null,q[0]),el('div',{class:'row'},q[1].map((v,i)=>btn(String(i+1),()=>{q[1][i]=v?0:1;r1()},!!v))))));
  const hit=k=>QS.filter(q=>q[1].slice(0,k).some(Boolean)).length/QS.length,mrr=QS.reduce((s,q)=>{const p=q[1].indexOf(1);return s+(p>=0?1/(p+1):0)},0)/QS.length;
  m1.innerHTML=`hit@1 <b>${hit(1).toFixed(2)}</b> · hit@${K} <b>${hit(K).toFixed(2)}</b> · MRR <b>${mrr.toFixed(3)}</b>`};
 box.append(H('h3',null,'1 · hit@k e MRR'),H('p','muted','Cada pergunta tem 5 posições de resultado. Marcado = trecho relevante naquela posição.'),rng('k',1,5,K,v=>{K=v;r1()}),grid,m1);r1();
 /* 2. kappa */
 const J=[3,3,2,1,2,3,1,2,2,3,1,2],U=[3,2,2,1,1,3,1,3,2,3,2,2];const g2=el('div',{class:'stack'}),m2=el('div',{class:'stack'});
 const kappa=(a,b,w)=>{const n=a.length,k=3,O=[[0,0,0],[0,0,0],[0,0,0]];a.forEach((x,i)=>O[x-1][b[i]-1]++);const ra=[0,1,2].map(i=>O[i].reduce((s,v)=>s+v,0)),cb=[0,1,2].map(j=>O.reduce((s,r)=>s+r[j],0));
  let num=0,den=0;for(let i=0;i<k;i++)for(let j=0;j<k;j++){const wt=w?((i-j)**2)/((k-1)**2):(i===j?0:1);num+=wt*O[i][j];den+=wt*ra[i]*cb[j]/n}return den?1-num/den:1};
 const r2=()=>{g2.replaceChildren(...J.map((_,i)=>el('div',{class:'row'},H('span','muted','item '+(i+1)),H('span',null,'juiz'),...[1,2,3].map(v=>btn(String(v),()=>{J[i]=v;r2()},J[i]===v)),H('span',null,'humano'),...[1,2,3].map(v=>btn(String(v),()=>{U[i]=v;r2()},U[i]===v)))));
  const ag=J.filter((x,i)=>x===U[i]).length/J.length,k1=kappa(J,U,false),k2=kappa(J,U,true);
  m2.replaceChildren(H('p',null,`Concordância simples <b>${Math.round(ag*100)}%</b> · kappa <b>${k1.toFixed(2)}</b> · kappa ponderado quadrático <b>${k2.toFixed(2)}</b>`),
   H('div','callout '+(k2>=.6?'':'warn'),k2>=.6?'Juiz aceitável para comparar execuções com esta rubrica.':'Abaixo de 0,6: regra do projeto manda nova versão da rubrica (-v2.md) ou outro juiz, e recalibrar.'))};
 box.append(H('h3',null,'2 · Calibrar o juiz (12 itens, escala 1–3)'),m2,el('div',{class:'row'},btn('Juiz sempre dá 2',()=>{J.fill(2);r2()}),btn('Juiz igual ao humano',()=>{U.forEach((v,i)=>J[i]=v);r2()})),g2);r2();
 /* 3. infra x conteúdo */
 let infra=3,contar=false;const m3=H('p',null,'');
 const r3=()=>{const n=50,json=n-infra-2,val=contar?json/n:json/(n-infra);m3.innerHTML=`JSON válido <b>${Math.round(val*100)}%</b> · taxa_erro_api <b>${Math.round(infra/n*100)}%</b> · denominador de conteúdo <b>${contar?n:n-infra}</b>. `+(contar?'Contando timeouts como conteúdo, uma GPU ocupada parece um modelo que erra JSON.':`Do jeito do projeto: 2 respostas realmente inválidas em ${n-infra} respondidas.`)};
 const ck=el('input',{type:'checkbox'});ck.addEventListener('change',()=>{contar=ck.checked;r3()});
 box.append(H('h3',null,'3 · Infraestrutura não é conteúdo'),rng('Chamadas com timeout/5xx (de 50)',0,25,infra,v=>{infra=v;r3()}),el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},ck,H('span',null,'Contar falha de infraestrutura contra o conteúdo (errado)')),m3);r3()};
})();
