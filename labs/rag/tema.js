/* Tema: RAG ponta a ponta (migra "Lab de Ingestão e Chunking" + "Lab de Retrieval e Citação"). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const pct=P=>P.c.resp?Math.round((P.c.rOk||0)/P.c.resp*100):0;
const okPct=(P,n,m)=>(P.c.resp||0)>=n&&pct(P)>=(m||85);

function enviados(c){return Math.min(c.topk,Math.floor(c.orc/c.tam))}
function qBase(c){let q=c.estrutura?.4:.3;if(c.tam>1500)q*=1500/c.tam;return q}
function pIn(c){const q=qBase(c),cand=c.rerank?Math.max(c.topk,8)+4:c.topk;let p=1-Math.pow(1-q,cand);
 const cut=Math.max(0,Math.min(1,(c.scoreMin-.55)/.25));p*=1-cut;return p}
function pSent(c){const k=c.topk,s=enviados(c);let p=pIn(c)*(c.rerank?(s>=1?1:0):Math.min(1,s/k));if(s*c.tam>8000)p*=.9;return p}

function pergunta(P){const c=P.cfg,s=P.s;const semFonte=P.rand()<c.semFonte/100;
 let r,why,tipo='ok';const sent=!semFonte&&P.rand()<pSent(c);
 if(semFonte){if(c.abster){r='ok';why='“Não encontrei isso nas normas consultadas.” (correto: não há fonte)'}else{r='fail';why='inventou uma resposta sem fonte';P.count('aluc')}}
 else if(sent){
  if(!c.limpeza&&P.rand()<.35){r='fail';why='o trecho trazia “84 parcelas” (redação revogada) e o modelo usou';P.count('revog')}
  else if(!c.citaCodigo&&P.rand()<.15){r='fail';why='o modelo escreveu uma citação que não existe';P.count('citInv')}
  else if(c.tam<300&&P.rand()<(300-c.tam)/300){r='fail';why='chunk pequeno demais: a resposta ficou sem o contexto do caput'}
  else if(c.estrutura){r='ok';why='respondeu citando o artigo (IN 138 — art. 6º, I)'}
  else{r='mid';why='respondeu certo, mas só consegue citar o documento'}}
 else{if(c.abster){r='mid';why='recusa falsa: a fonte existe, mas não chegou ao modelo';P.count('rf')}else{r='fail';why='trecho certo não chegou e o modelo respondeu de memória';P.count('aluc')}}
 if(r==='fail'&&!c.teto&&P.rand()<.8)P.count('indev');
 const sv=enviados(c);s.lastCtx=sv*c.tam;s.lastLat=Math.round(30+(c.rerank?250:0)+s.lastCtx/4*.02+400);s.ultima={r,why,semFonte};
 P.send('perg','busca','ok',()=>{P.send('idx','busca','ok',null,{ring:true,r:4});
  const nx=()=>P.send('ctx','llm',sent||semFonte?'ok':'mid',()=>P.send('llm','cita',r,()=>P.send('cita','resp',r,()=>{
   P.count('resp');if(r==='ok')P.count('rOk');else if(r==='mid')P.count('rMid');else P.count('rFail');P.win('resp',r);P.log('resposta',{r,semFonte,sent})})));
  if(c.rerank)P.send('busca','rerank','ok',()=>P.send('rerank','ctx',sent?'ok':'mid',nx));else P.send('busca','rerank',sent?'ok':'mid',()=>P.send('rerank','ctx',sent?'ok':'mid',nx))})}
function ingere(P){const c=P.cfg;P.send('ing','chunk',c.limpeza?'ok':'fail',()=>P.send('chunk','idx',c.estrutura?'ok':'mid',()=>{P.s.ing++}))}

const palco={
 nodes:[
  {id:'ing',label:'Ingestão',x:.1,y:.16},{id:'chunk',label:'Chunker',x:.36,y:.16},{id:'idx',label:'Índice',x:.62,y:.16},
  {id:'perg',label:'Pergunta',x:.1,y:.5},{id:'busca',label:'Busca',x:.36,y:.5},{id:'rerank',label:'Rerank',x:.62,y:.5},{id:'ctx',label:'Contexto',x:.88,y:.5},
  {id:'resp',label:'Resposta',x:.36,y:.84},{id:'cita',label:'Citação',x:.62,y:.84},{id:'llm',label:'LLM',x:.88,y:.84}],
 edges:[{from:'ing',to:'chunk'},{from:'chunk',to:'idx'},{from:'idx',to:'busca'},{from:'perg',to:'busca'},{from:'busca',to:'rerank'},{from:'rerank',to:'ctx'},{from:'ctx',to:'llm'},{from:'llm',to:'cita'},{from:'cita',to:'resp'}],
 defaults:{carga:8,semFonte:15,limpeza:true,estrutura:true,tam:1200,topk:5,rerank:false,scoreMin:.45,orc:9000,citaCodigo:true,abster:true,teto:true},
 controls:[
  {type:'range',key:'carga',label:'Perguntas por minuto',min:0,max:12},
  {type:'range',key:'semFonte',label:'Perguntas sem fonte no corpus',min:0,max:80,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'limpeza',label:'Limpar redações superadas'},
  {type:'toggle',key:'estrutura',label:'Chunking',onTxt:'por estrutura (artigo)',offTxt:'tamanho fixo'},
  {type:'range',key:'tam',label:'Tamanho máximo do chunk',min:150,max:4000,step:50,fmt:v=>v+' car.'},
  {type:'range',key:'topk',label:'top-k',min:1,max:10},
  {type:'toggle',key:'rerank',label:'Reranking (cross-encoder)'},
  {type:'range',key:'scoreMin',label:'Score mínimo',min:.3,max:.75,step:.01,fmt:v=>(+v).toFixed(2)},
  {type:'range',key:'orc',label:'Orçamento de contexto',min:1000,max:16000,step:500,fmt:v=>v+' car.'},
  {type:'toggle',key:'citaCodigo',label:'Citação',onTxt:'montada pelo código',offTxt:'escrita pelo modelo'},
  {type:'toggle',key:'abster',label:'Falha fechada (“não encontrei”)'},
  {type:'toggle',key:'teto',label:'Confiança limitada pelo score'}],
 presets:[
  {label:'Projeto (F2)',cfg:{}},
  {label:'Derrubar a limpeza',cfg:{limpeza:false}},
  {label:'Tamanho fixo, chunk gigante',cfg:{estrutura:false,tam:3500}},
  {label:'Busca estreita (k=1, mínimo 0,65)',cfg:{topk:1,scoreMin:.65,orc:2000}},
  {label:'Modelo escreve a citação',cfg:{citaCodigo:false,teto:false}},
  {label:'Sem falha fechada',cfg:{abster:false,semFonte:40}}],
 counters:[
  {key:'acC',label:'Acerto',get:P=>P.c.resp?pct(P)+'%':'—',dep:['resp']},
  {key:'aluc',label:'Sem base',tone:'fail'},
  {key:'revog',label:'Revogadas',tone:'fail'},
  {key:'citInv',label:'Citação inventada',tone:'fail'},
  {key:'rf',label:'Recusas falsas',tone:'mid'},
  {key:'indev',label:'ALTA indevida',tone:'fail'}],
 windows:[{key:'resp',label:'Últimas respostas',size:10}],
 legend:[['ok','certa com artigo (ou “não encontrei” correto)'],['mid','só documento ou recusa falsa'],['fail','errada'],['mute','controle']],
 configNome:'config/rag.yml (simulação)',
 init(){return {ing:0,lastCtx:0,lastLat:0,ultima:null}},
 tick(P){const c=P.cfg;if(c.carga>0)P.every('q',12/c.carga,()=>pergunta(P));P.every('ing',5,()=>ingere(P))},
 paint(P){const c=P.cfg,s=P.s,sv=enviados(c);
  P.node('ing',{st:c.limpeza?'on':'alert',sub:c.limpeza?'limpa':'com histórico'});
  P.node('chunk',{st:c.estrutura?'on':'mid',sub:(c.estrutura?'artigo':'fixo')+' · '+c.tam});
  P.node('idx',{st:'on',sub:'bge-m3 · pgvector'});
  P.node('perg',{st:c.carga?'on':'off',sub:c.semFonte+'% sem fonte'});
  P.node('busca',{st:'on',sub:'top-'+c.topk+' · ≥'+(+c.scoreMin).toFixed(2)});
  P.node('rerank',{st:c.rerank?'on':'off',sub:c.rerank?'top-20 → '+c.topk:'desligado'});
  P.node('ctx',{st:sv<c.topk?'mid':'on',sub:sv+' trechos · '+Math.round(sv*c.tam/100)/10+'k'});
  P.node('llm',{st:c.abster?'on':'mid',sub:c.abster?'falha fechada':'responde sempre'});
  P.node('cita',{st:c.citaCodigo?'on':'alert',sub:c.citaCodigo?'metadados':'modelo escreve'});
  P.node('resp',{st:(P.c.aluc||P.c.revog||P.c.citInv)?'alert':'idle',sub:c.teto?'conf. limitada':'conf. declarada'})},
 configText(c){return [
  '# config/rag.yml (simulação didática)',
  'ingestao:',
  '  limpar_redacoes_superadas: '+c.limpeza,
  '  estrategia: '+(c.estrutura?'estrutura   # um chunk por artigo':'tamanho-fixo   # overlap 200'),
  '  tamanho_maximo: '+c.tam,
  'retrieval:',
  '  top-k: '+c.topk,
  '  rerank: '+(c.rerank?'cross-encoder (top-20)':'nenhum'),
  '  score-minimo: '+(+c.scoreMin).toFixed(2),
  '  teto-contexto-caracteres: '+c.orc,
  'resposta:',
  '  citacao: '+(c.citaCodigo?'metadados dos trechosUsados':'texto do modelo'),
  '  falha_fechada: '+c.abster,
  '  confianca: '+(c.teto?'min(declarada, teto pelo score)   # 0,55 MEDIA / 0,70 ALTA':'declarada pelo modelo'),
  '# perguntas sem fonte: '+c.semFonte+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.ultima)t.push(`Última: <b>${s.ultima.r==='ok'?'certa':s.ultima.r==='mid'?'ressalva':'errada'}</b>, ${s.ultima.why}.`);
  t.push(`Chance de o trecho certo chegar ao modelo: <b>${Math.round(pSent(c)*100)}%</b> (${enviados(c)} trecho(s), ~${s.lastCtx||enviados(c)*c.tam} caracteres; latência ~${s.lastLat||0} ms).`);
  if(P.c.resp)t.push(`Acerto <b>${pct(P)}%</b> em ${P.c.resp}.`);
  if(enviados(c)<c.topk)t.push(`O orçamento cortou ${c.topk-enviados(c)} trecho(s) do top-${c.topk}.`);
  return t.join(' ')}
};

/* ---------- conteúdo migrado (Ingestão e Chunking + Retrieval e Citação) ---------- */
const CON=[
 ['RAG (Retrieval-Augmented Generation)','Buscar informação relevante e incluí-la no prompt antes da geração.','Três etapas: recuperar (embedding + busca), aumentar (montar o prompt com os trechos) e gerar. A qualidade final depende das três; a maioria dos problemas está na primeira, e a qualidade do RAG é decidida antes da busca, na ingestão.','Prova com consulta: o aluno não precisa decorar, mas precisa achar a página certa e não inventar o que não está nela.','Pergunta dos 108 meses: sem RAG, 84 ou 96 (redações antigas).','Conhecimento que muda, é privado ou precisa de fonte.'],
 ['Extração de texto','Converter o formato original em texto corrido preservando o que importa.','PDF não tem estrutura semântica: é texto posicionado na página. Quebras de linha caem no meio de frases. HTML tem estrutura, mas também lixo (menus, texto riscado).','Transcrever um documento antigo: além de copiar, saber o que é nota de rodapé e o que foi riscado.','jsoup descarta &lt;s&gt;/&lt;strike&gt;/&lt;del&gt; porque o Planalto marca dispositivos revogados assim.','Primeiro passo, e o mais subestimado.'],
 ['Higiene do corpus','Remover do texto aquilo que levaria o modelo a uma resposta errada.','O PDF consolidado da IN 138 empilha redações antigas antes da vigente. RedacoesSuperadas monta uma árvore (artigo, §, inciso, alínea, item): irmãos adjacentes com o mesmo rótulo são versões do mesmo dispositivo e só o último fica; nó com nota “(Alterado/Revogado pela …)” cai com os filhos.','Tirar da estante as edições antigas do manual.','Sem isso, a busca por “prazo máximo” traz “84 parcelas”.','Sempre que o documento carrega histórico.'],
 ['Chunking','Dividir documentos em trechos indexados e recuperados individualmente.','Chunk pequeno demais perde contexto; grande demais dilui o vetor e gasta contexto do LLM. A melhor unidade é a que tem sentido sozinha e pode ser citada.','Recortar um livro em fichas: uma ficha por ideia, com o título do capítulo no topo.','Estrutura × tamanho fixo: artigo certo no top-3 em 59% × 9%.','Em qualquer RAG.'],
 ['Metadados e cabeçalho','Informação sobre o trecho guardada junto dele.','Metadados servem para filtrar (vigência, modelo) e citar (referência, dispositivo). O cabeçalho “referência — dispositivo” entra no próprio embedding.','Etiqueta da ficha.','“IN PRES/INSS 138/2022 — art. 5º, V”.','Sempre: a citação vem dos metadados, nunca do texto gerado.'],
 ['Tabelas e listas longas','Estruturas que não cabem bem num chunk.','O Anexo II (espécies vedadas) virava 2 chunks gigantes. A correção divide em blocos de 4 linhas, repetindo o cabeçalho, com dispositivo “espécies 025 a 036”.','Fatiar uma planilha mantendo o cabeçalho em cada página.','Pergunta sobre a espécie 031 passou a achar o bloco.','Tabelas, glossários, anexos.'],
 ['Ingestão idempotente','Rodar a ingestão de novo produz o mesmo estado, sem duplicar e sem buraco.','Id = UUID de documento|estratégia|modelo|ordem. add faz upsert; depois apagam-se as sobras do mesmo documento, estratégia e modelo. A busca nunca fica sem dados no meio.','Trocar os pneus com o carro andando: põe o novo antes de tirar o velho.','Documento com 40 chunks que tinha 42: apaga ordens 41 e 42.','Sempre.'],
 ['Top-k, score mínimo e orçamento','Quantos trechos e quantos caracteres vão ao modelo.','Mais trechos aumentam a chance de ter a resposta, mas também ruído, latência e “lost in the middle”. Score mínimo 0,45 corta ruído; teto de 9.000 caracteres no código, independente do top-k.','Levar à prova só as páginas marcadas, e no máximo 10.','Top-5 → 4 acima de 0,45 → 4 enviados.','Sempre: contexto é recurso escasso.'],
 ['Reranking','Reordenar os N candidatos com um modelo mais preciso (cross-encoder) que lê pergunta e trecho juntos.','Recupera-se mais (top-20/50) com o vetor, barato; o reranker escolhe os melhores para o contexto. Custa uma chamada a mais (dezenas a centenas de ms). Planejado no projeto.','Peneira grossa e peneira fina.','hit@k bom mas top-1 errado: o reranker sobe o trecho certo.','Quando o trecho certo aparece no top-20 mas não no top-3.'],
 ['Grounding e citação pelo código','Cada afirmação apoiada no contexto; a fonte exibida é montada pelo código a partir dos ids que o modelo indicou.','O modelo devolve trechosUsados: [2, 4]; o service busca os metadados e monta a fonte. Ids inválidos são descartados. O guardrail de números aceita R$ e % só se estiverem nos trechos citados.','O aluno aponta o número da página; o professor lê o título no livro.','fontes: ["IN PRES/INSS 138/2022 — art. 5º, V"]','Sempre que a fonte importa.'],
 ['Abstenção e confiança derivada','Responder “não encontrei” sem contexto suficiente; usar o score como teto da confiança.','Falha fechada: sem trechos ou contextoSuficiente falso → “Não encontrei isso nas normas consultadas.”, BAIXA, sem fontes. Teto: ≥ 0,70 ALTA, ≥ 0,55 MEDIA, abaixo BAIXA; final = mínimo. Como os scores separam mal (0,67 × 0,61), o score só limita, nunca eleva.','Quem não tem certeza diz que vai verificar.','Modelo diz ALTA, melhor trecho citado 0,62 → MEDIA.','Quando errar é pior que não responder.']];
const QUIZ=[
 ['Por que o tamanho fixo empatou no documento e perdeu no artigo?',['Outro modelo','Corta artigos ao meio e não tem o dispositivo nos metadados','Tem mais chunks','Por acaso'],1,'O documento certo aparece, mas o trecho não corresponde a um artigo inteiro.'],
 ['Uma norma traz três redações do mesmo inciso em sequência. Qual fica?',['A primeira','A última, que é a vigente','As três','Nenhuma'],1,'Irmãos adjacentes com o mesmo rótulo: fica o último.'],
 ['Rodar a ingestão duas vezes seguidas deve:',['Duplicar os vetores','Gerar o mesmo estado (idempotente)','Apagar tudo','Falhar'],1,'Ids determinísticos + upsert + remoção de sobras.'],
 ['Para que serve o cabeçalho “referência — dispositivo” no texto do chunk?',['Decoração','Entra no embedding e ajuda a busca e o modelo a saber de onde é o trecho','Para o Flyway','Para o guardrail'],1,'O vetor passa a carregar a origem.'],
 ['A busca não encontra a espécie 031 no Anexo II. Primeira suspeita?',['Modelo de chat ruim','Chunk gigante com a tabela inteira (vetor diluído)','Timeout','Falta de GPU'],1,'Diagnóstico real; a tabela foi dividida em blocos.'],
 ['O modelo indicou trechosUsados: [7], mas só existem 4 trechos. O que acontece?',['Cita o trecho 7','Id descartado; sem fontes; confiança no máximo MEDIA','Erro 500','Cita todos'],1,'Nunca se assume “todos os trechos”.'],
 ['Melhor score citado 0,62, confiança declarada ALTA. Final?',['ALTA','MEDIA','BAIXA'],1,'0,62 → teto MEDIA; final = mínimo.'],
 ['Por que o score só limita e nunca eleva a confiança?',['Regra do pgvector','Separa mal respostas certas de erradas','Economia','O modelo é melhor'],1,'Medianas 0,67 × 0,61.'],
 ['A busca falhou (banco fora). O que o usuário recebe?',['503','“Não encontrei” com log ERROR','Resposta de memória','Timeout'],1,'Degradação: segue sem contexto e falha fechada.'],
 ['“108 parcelas é o máximo?” e a norma diz “cento e oito”. Melhoria indicada?',['Modelo maior','Busca híbrida com BM25 e normalização','Temperatura maior','Menos trechos'],1,'Números literais são o ponto fraco da busca vetorial.']];
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

window.TEMA={
id:'rag',titulo:'RAG ponta a ponta: ingestão, chunking, retrieval, reranking e citação',curto:'RAG ponta a ponta',alvo:4,
premissa:'Nível assumido: intermediário. Une os labs “Ingestão e Chunking” e “Retrieval e Citação” do projeto pessoal Assistente Consignado (normas públicas do INSS). Probabilidades do palco são didáticas; os números de eval citados foram medidos no projeto.',
palco,
inicio:{titulo:'Buscar antes de responder, e provar de onde veio',
 lead:'RAG = buscar antes de responder. O modelo só pode afirmar o que está nos trechos, a fonte citada vem dos metadados (nunca do texto gerado) e, sem contexto suficiente, a resposta é “não encontrei”. E a qualidade é decidida antes da busca: texto sujo e chunks mal cortados geram citações erradas, por melhor que seja o modelo.',
 pontos:[['Por que existe','O conhecimento do modelo é congelado no treino, genérico e sem fonte. Normas mudam (108 parcelas) e o usuário precisa conferir de onde veio a resposta.'],
  ['Que problema resolve','Alucinação, respostas desatualizadas, citações inventadas e confiança alta sem base.'],
  ['Onde se usa','Assistentes jurídicos e regulatórios, suporte sobre documentação, busca corporativa, copilotos sobre bases internas.'],
  ['O palco','Em cima, a ingestão (limpeza → chunker → índice). No meio, a pergunta (busca → rerank → contexto). Embaixo, a geração (LLM → citação → resposta).']]},
labIntro:'Mexa nos controles. O rag.yml muda junto. Abaixo, as duas bancadas dos labs anteriores: chunking de uma norma fictícia e o simulador do ResponderPerguntaService.',

context:[
 {titulo:'O RAG do projeto',cfg:{},texto:'Corpus limpo, um chunk por artigo, top-5 filtrado, score mínimo 0,45, teto de 9.000 caracteres, citação montada pelo código e falha fechada. A maioria das respostas cita o artigo.',olhe:'a linha de cima indexando e a de baixo respondendo; as respostas azuis.',foco:['busca','ctx','cita']},
 {titulo:'Sem limpeza: “84 parcelas”',cfg:{limpeza:false},texto:'O PDF consolidado da IN 138 empilha redações antigas antes da vigente. Sem limpeza, o trecho certo chega ao modelo carregando 84 e 96 parcelas, e às vezes ele usa a errada.',olhe:'tokens vermelhos na ingestão e o contador “Revogadas”.',foco:['ing']},
 {titulo:'Tamanho fixo e chunk gigante',cfg:{estrutura:false,tam:3500},texto:'Cortes por tamanho ignoram artigos: dá para achar o documento, mas não citar o dispositivo. E chunk grande dilui o vetor: o trecho certo cai no ranking.',olhe:'respostas violeta (só o documento) e o Chunker em violeta.',foco:['chunk']},
 {titulo:'Busca estreita demais',cfg:{topk:1,scoreMin:.65,orc:2000},texto:'Top-1, score mínimo alto e orçamento pequeno: o trecho certo muitas vezes não chega. Com falha fechada, isso vira recusa falsa: “não encontrei” para algo que está no corpus.',olhe:'o contador “Recusas falsas”.',foco:['busca','ctx']},
 {titulo:'Reranking',cfg:{topk:3,rerank:true},texto:'O vetor recupera mais candidatos; o cross-encoder lê pergunta e trecho juntos e sobe o certo para o topo. Custa uma chamada a mais (~250 ms aqui).',olhe:'o nó Rerank aceso e o acerto com top-3.',foco:['rerank']},
 {titulo:'Modelo escreve a citação',cfg:{citaCodigo:false,teto:false,abster:false,semFonte:40},texto:'Sem citação pelo código, sem falha fechada e com confiança autodeclarada: normas plausíveis e inexistentes, respostas sem base e ALTA em tudo.',olhe:'contadores “Citação inventada”, “Sem base” e “ALTA indevida”.',foco:['llm','cita','resp']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Componentes da ingestão',`<ul>${[['Catálogo','data/normas/catalogo.yaml: id, título, referência, vigência, URL oficial e arquivo de cada documento.'],['Extratores','PDF com PagePdfDocumentReader (PDFBox), HTML com jsoup, JSON do BCB (campo Texto em HTML).'],['Limpeza','Descartar &lt;s&gt;, &lt;strike&gt;, &lt;del&gt;; remover rodapés; RedacoesSuperadas mantém só a redação vigente.'],['Chunker por estrutura','Um chunk por artigo; artigo grande dividido sem misturar incisos do caput com parágrafos; dispositivo preciso (“art. 5º, VI a IX”).'],['Chunker de tamanho fixo','Janelas de 1.000 caracteres com 200 de sobreposição. Simples, ignora a estrutura.'],['Cabeçalho do chunk','Cada trecho começa com “referência — dispositivo”, que entra no embedding.'],['Reingestão idempotente','Ids determinísticos, upsert e remoção das sobras depois, sem janela vazia.']].map(x=>`<li><b>${x[0]}.</b> ${x[1]}</li>`).join('')}</ul>`],
  ['Componentes da resposta',`<ul>${[['Retriever','Porta BuscaDeTrechos: top-k com filtro de vigência, modelo e estratégia.'],['Score mínimo','Trechos abaixo de 0,45 nem vão ao modelo.'],['Orçamento de contexto','Teto de 9.000 caracteres somados, aplicado no código.'],['Prompt com trechos numerados','&lt;trecho id="n"&gt;…&lt;/trecho&gt; para o modelo apontar quais usou.'],['Sinais do modelo','contextoSuficiente e trechosUsados (ids).'],['Citação','fontes = referência + dispositivo dos metadados dos trechos usados.'],['Confiança limitada','Mínimo entre a declarada e um teto pelo melhor score citado.']].map(x=>`<li><b>${x[0]}.</b> ${x[1]}</li>`).join('')}</ul>`],
  ['No projeto: ingestão','<ul><li>Profile <code>ingestao</code>: <code>docker compose up -d</code> e <code>./mvnw -pl bootstrap -am spring-boot:run -Dspring-boot.run.profiles=ingestao</code>.</li><li>12 documentos catalogados (10 com arquivo, 2 só com URL), só de domínios oficiais.</li><li>RedacoesSuperadas: árvore de dispositivos; nota de alteração vale para o menor nó que a contém; rótulo exige espaço e maiúscula depois.</li><li>Chunker por estrutura: “Art.” entre aspas (citação de outra IN) não abre artigo novo; Anexo II em blocos de 4 linhas.</li><li>Porta EstrategiaDeChunking com duas implementações, configurável em config/rag.yml.</li><li>Teste de caracterização contra o PDF real (ExtracaoDoCorpusTest) confere o art. 36, II com alíneas a-d.</li></ul><p class="muted">Arquivos: data/normas/catalogo.yaml, RedacoesSuperadas.java, ChunkerPorEstrutura.java, ChunkerTamanhoFixo.java, EstrategiaDeChunking.java, ExtracaoDoCorpusTest.java.</p>'],
  ['No projeto: retrieval e citação','<ul><li>PgVectorBuscaDeTrechos implementa BuscaDeTrechos; topK configurável e filtro fixo.</li><li>Prompt v2/v3 recebe &lt;trecho id="n"&gt;; o modelo devolve contextoSuficiente e trechosUsados.</li><li>Fontes montadas dos metadados; ids inválidos descartados; vazio = sem fontes e no máximo MEDIA.</li><li>Falha do retrieval degrada para “sem contexto” com log ERROR; a pergunta não cai.</li><li>Métricas: assistente.rag.retrieval.latencia, .trechos, assistente.rag.sem_contexto, .falhas; log resposta_confianca com melhor score, declarada, teto e final.</li><li>RagIntegracaoTest: Testcontainers com pgvector + Flyway + Ollama falso via WireMock.</li></ul><p class="muted">Arquivos: ResponderPerguntaService.java, PgVectorBuscaDeTrechos.java, BuscaDeTrechos.java, RagIntegracaoTest.java, AvaliacaoRetrievalTest.java, config/rag.yml.</p>'],
  ['Trilha de 30 minutos por dia (6 dias)','<ol><li>Contexto: seis cenas.</li><li>Passos: pipeline de ingestão.</li><li>Lab: bancada de chunking.</li><li>Passos: da pergunta à fonte; Lab: simulador do service.</li><li>Cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Overlap × duplicação','Sobreposição repete parte do texto de propósito para não cortar frases; não é dado duplicado por erro.'],
  ['Chunk × documento','A citação pode ser do documento (genérica) ou do chunk (“art. 5º, VI”). Só a segunda ajuda o usuário a conferir.'],
  ['Recuperado × citado','Recuperados vão ao modelo; citados são os que ele disse ter usado. Fontes e âncora de números usam só os citados.'],
  ['Não encontrei × fora de escopo','“Não encontrei” é pergunta válida sem resposta no corpus. Fora de escopo é pergunta que o assistente não deve responder.']]}],

passosCfg:{},
passos:[
 {titulo:'Pipeline de ingestão',passos:fl([
  ['Lê o catálogo','Cada entrada diz o tipo, o arquivo e a vigência. Documentos fora de vigor (MP 1.355, que caducou) ficam marcados e não entram no retrieval.','- id: in-138-2022\n  titulo: IN PRES/INSS 138/2022\n  vigente: true\n  url_oficial: https://www.in.gov.br/...\n  arquivo: originais/in-138-consolidada.pdf   # ilustrativo'],
  ['Extrai o texto','PDF página a página (PDFBox), HTML com jsoup, JSON do BCB.',null],
  ['Limpa','Remove rodapés “Página X de Y”, texto riscado e redações superadas.','VI - prazo de até 84 parcelas; (Redação dada por ...)\nVI - prazo de até 96 parcelas; (Alterado por ...)\n→ VI - prazo de até 108 parcelas;'],
  ['Corta em chunks','Estratégia estrutura: um por artigo, máximo 1.500 caracteres; artigo grande dividido sem misturar incisos e parágrafos.',null],
  ['Adiciona cabeçalho e gera embeddings','“IN PRES/INSS 138/2022 — art. 5º, VI” no início de cada chunk; bge-m3 no Ollama.',null],
  ['Upsert e remove sobras','Id determinístico; se o documento agora tem 40 chunks e antes 42, apaga 41 e 42 do mesmo documento, estratégia e modelo.','UUID id = UUID.nameUUIDFromBytes((doc+"|"+estrategia+"|"+modelo+"|"+ordem).getBytes());\n→ vectorStore.add(chunks);   // upsert\n→ removerSobras(doc, estrategia, modelo, chunks.size());']],
  [{foco:['ing']},{foco:['ing']},{foco:['ing'],cfg:{limpeza:true}},{foco:['chunk'],caminho:['ing','chunk']},{foco:['chunk','idx'],caminho:['chunk','idx']},{foco:['idx']}])},
 {titulo:'Da pergunta à fonte citada',passos:fl([
  ['Busca','Top-5 por cosseno, filtrado por vigente, modelo e estratégia.','#1 0,71 IN 138 — art. 5º, V\n#2 0,64 Lei 10.820 — art. 6º, § 5º\n#3 0,58 IN 138 — art. 6º\n#4 0,47 Res. CNPS 1.368 — art. 1º\n#5 0,42 IN 207 — art. 2º'],
  ['Reranking (opcional)','Recupera top-20 e o cross-encoder reordena lendo pergunta + trecho.','~ candidatos = busca(q, k=20)\n→ top = reranker.ordenar(q, candidatos)[:5]'],
  ['Corte por score e orçamento','#5 (0,42) não vai ao modelo; soma em ordem até 9.000 caracteres.','~ 5 recuperados → 4 elegíveis → 4 enviados (6.700 car.)'],
  ['Geração com trechos numerados','O modelo classifica escopo, responde e indica o que usou.','{"foraDeEscopo":false,"contextoSuficiente":true,\n "trechosUsados":[1,2],"confianca":"ALTA",\n "resposta":"A margem para empréstimo é de 35% do benefício..."}'],
  ['Citação pelo código','Ids 1 e 2 → metadados. Id inexistente seria descartado.','fontes: ["IN PRES/INSS 138/2022 — art. 5º, V",\n         "Lei 10.820/2003 — art. 6º, § 5º"]'],
  ['Confiança','Melhor score citado = 0,71 → teto ALTA. Declarada ALTA. Final = ALTA. Se contextoSuficiente fosse falso: “Não encontrei isso nas normas consultadas.”','var teto = melhor >= 0.70 ? ALTA : melhor >= 0.55 ? MEDIA : BAIXA;\n→ var finalConf = min(declarada, teto);']],
  [{foco:['perg','busca'],caminho:['perg','busca']},{foco:['rerank'],caminho:['busca','rerank'],cfg:{rerank:true}},{foco:['ctx'],caminho:['rerank','ctx']},{foco:['llm'],caminho:['ctx','llm']},{foco:['cita'],caminho:['llm','cita']},{foco:['resp'],caminho:['cita','resp']}])}],

cenarios:[
 Q('Limpeza desligada. A pergunta “qual o prazo máximo?” às vezes responde…',['108 parcelas sempre','84 parcelas, citando o artigo certo','Não encontrei','Erro'],1,
  'O trecho certo chega, mas carrega redações revogadas; o modelo pode usar a errada, e a citação parece confiável.',
  {titulo:'Sem limpeza',situacao:'Ingestão sem RedacoesSuperadas.',skill:'ingestao',setup:{limpeza:false,carga:12,semFonte:0},rotulo:'sem limpeza',
   ate:P=>(P.c.revog||0)>=2,tempo:14,resultado:P=>`${P.c.revog||0} resposta(s) com redação revogada em ${P.c.resp||0}.`,
   erros:['Achar que o modelo “sabe” qual redação vale.','Apagar o documento em vez de limpar o histórico.']}),
 Q('Tamanho fixo de 3.500 caracteres. O que acontece com as respostas certas?',['Citam o artigo','Citam só o documento, e o trecho certo cai no ranking','Ficam mais precisas','Nada'],1,
  'Sem fronteira de artigo, não há dispositivo; chunk grande dilui o vetor.',
  {titulo:'Chunk fixo e gigante',situacao:'Tamanho fixo, 3.500 caracteres.',skill:'chunking',setup:{estrutura:false,tam:3500,carga:12},rotulo:'fixo 3.500',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`${P.c.rMid||0} só com documento, ${P.c.rOk||0} com artigo, acerto ${pct(P)}%.`,
   erros:['Medir só hit@k de documento.']}),
 Q('Top-1, score mínimo 0,65, orçamento de 2.000. O que mais aparece?',['Alucinações','Recusas falsas: a fonte existe e não chega','Citações inventadas','Respostas mais certas'],1,
  'Com falha fechada, retrieval estreito vira “não encontrei” indevido: o caso real de BPC e bloqueio inicial.',
  {titulo:'Busca estreita',situacao:'k=1, mínimo 0,65, teto 2.000.',skill:'retrieval',setup:{topk:1,scoreMin:.65,orc:2000,carga:12},rotulo:'busca estreita',
   ate:P=>(P.c.rf||0)>=3,tempo:14,resultado:P=>`${P.c.rf||0} recusas falsas em ${P.c.resp||0}.`,
   erros:['Subir o score mínimo para “ter certeza”.']}),
 Q('Com top-3 e reranking ligado, o acerto comparado a top-3 sem rerank:',['Igual','Sobe: o cross-encoder traz o trecho certo do top-20','Cai','Zera'],1,
  'Peneira grossa barata + peneira fina precisa.',
  {titulo:'Reranking',situacao:'top-3 com reranker sobre 20 candidatos.',skill:'retrieval',antes:{topk:3},setup:{topk:3,rerank:true,carga:12},rotulo:'rerank',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`Acerto ${pct(P)}%; latência ~${P.s.lastLat} ms.`,
   erros:['Rerankear só o top-3 (nada para reordenar).']}),
 Q('O modelo passa a escrever a citação. O que aparece?',['Nada','Normas e artigos plausíveis que não existem','Citações mais completas','Erro de parse'],1,
  'O modelo gera texto plausível, inclusive referências. Citação pelo código elimina essa classe de erro.',
  {titulo:'Citação pelo modelo',situacao:'Citação escrita pelo modelo, confiança declarada.',skill:'citacao',setup:{citaCodigo:false,teto:false,carga:12},rotulo:'modelo cita',
   ate:P=>(P.c.citInv||0)>=2,tempo:16,resultado:P=>`${P.c.citInv||0} citação(ões) inventada(s); ${P.c.indev||0} respostas erradas com ALTA.`,
   erros:['Pedir “cite a fonte” no prompt e confiar.']}),
 Q('40% das perguntas não têm fonte e a falha fechada está desligada. O que acontece?',['O modelo diz “não sei”','O modelo responde mesmo assim, sem base','Erro','Nada'],1,
  'Sem a regra no código, o modelo tende a responder. Falha fechada transforma isso em “não encontrei”.',
  {titulo:'Sem falha fechada',situacao:'40% sem fonte, falha fechada desligada.',skill:'abstencao',setup:{abster:false,semFonte:40,carga:12},rotulo:'sem falha fechada',
   ate:P=>(P.c.aluc||0)>=3,tempo:14,resultado:P=>`${P.c.aluc||0} respostas sem base em ${P.c.resp||0}.`,
   erros:['Confiar em contextoSuficiente sem regra no código.']})],

skills:[
 {id:'ingestao',nome:'Ingestão e higiene do corpus',curto:'Ingestão',
  main:Q('Limpeza desligada: qual erro aparece?',['Citação inventada','Resposta com redação revogada','Recusa falsa'],1,'O trecho certo traz 84/96 parcelas.',
   {setup:{limpeza:false,semFonte:0,carga:12},rotulo:'sem limpeza',ate:P=>(P.c.revog||0)>=2,tempo:12,resultado:P=>`${P.c.revog||0} revogadas.`}),
  nar:Q('Três redações do mesmo inciso em sequência. Qual fica?',['A primeira','A última','As três'],1,'Irmãos adjacentes com mesmo rótulo: fica o último.'),
  devil:Q('Mais simples apagar e reinserir tudo a cada ingestão. Concorda?',['Sim','Não: abre uma janela sem dados; upsert por id determinístico e remoção de sobras depois','Só à noite'],1,'Idempotente e sem buraco.'),
  explica:'Extração (PDFBox, jsoup), <b>limpeza</b> (texto riscado, rodapés, <b>redações superadas</b>), chunk com cabeçalho e metadados, <b>upsert</b> por id determinístico e remoção das sobras. Documentos fora de vigor ficam catalogados, fora do retrieval.',
  reteste:Q('Por que o Planalto ajuda o jsoup?',['Usa JSON','Marca revogados com &lt;s&gt;/&lt;strike&gt;/&lt;del&gt;','Tem API'],1,'Dá para descartar por tag.'),
  tarefa:{texto:'Faça <b>12 respostas</b> com acerto <b>≥ 85%</b> e <b>nenhuma</b> redação revogada.',setup:{limpeza:false,carga:12},
   check:P=>okPct(P,12)&&!(P.c.revog),dica:'Ligue a limpeza e reinicie o palco.',ok:'Só a redação vigente no índice.'}},
 {id:'chunking',nome:'Chunking',curto:'Chunking',
  main:Q('Tamanho fixo de 3.500: o que muda?',['Cita artigo','Cita só documento e o vetor dilui','Nada'],1,'Sem fronteira de artigo, sem dispositivo.',
   {setup:{estrutura:false,tam:3500,carga:12},rotulo:'fixo 3.500',ate:P=>(P.c.resp||0)>=8,tempo:12,resultado:P=>`${P.c.rMid||0} só documento.`}),
  nar:Q('Qual unidade de chunk é melhor para normas?',['1.000 caracteres','O artigo (dispositivo citável)','A página do PDF'],1,'Unidade com sentido próprio e citável.'),
  devil:Q('Chunks bem pequenos (150 caracteres) são sempre mais precisos. Concorda?',['Sim','Não: perdem o contexto do caput e a resposta fica incompleta','Sim, com overlap'],1,'“II - 35% para empréstimo” sozinho não diz de quê.'),
  explica:'Por <b>estrutura</b>: um chunk por artigo, artigo grande dividido sem misturar incisos e parágrafos, tabelas em blocos com cabeçalho. <b>Tamanho fixo</b>: simples, ignora estrutura. Medido: artigo certo no top-3 em 59% × 9%.',
  reteste:Q('Como fatiar o Anexo II (tabela longa)?',['Um chunk só','Blocos de 4 linhas repetindo o cabeçalho','Não indexar'],1,'Vetor não dilui e o dispositivo fica preciso.'),
  tarefa:{texto:'Faça o acerto (com artigo citado) chegar a <b>≥ 85%</b> em 12 respostas.',setup:{estrutura:false,tam:3500,carga:12},
   check:P=>okPct(P,12),dica:'Chunking por estrutura e tamanho máximo perto de 1.200–1.500. Reinicie.',ok:'Chunk citável, vetor focado.'}},
 {id:'retrieval',nome:'Retrieval, reranking e orçamento',curto:'Retrieval',
  main:Q('k=1, mínimo 0,65 e orçamento 2.000. O que sobe?',['Alucinações','Recusas falsas','Citações inventadas'],1,'A fonte não chega.',
   {setup:{topk:1,scoreMin:.65,orc:2000,carga:12},rotulo:'estreita',ate:P=>(P.c.rf||0)>=2,tempo:12,resultado:P=>`${P.c.rf||0} recusas falsas.`}),
  nar:Q('Para que serve o teto de caracteres no código?',['Estética','Garantir o orçamento de contexto independente do top-k','Acelerar o índice'],1,'Contexto é recurso escasso.'),
  devil:Q('Top-k 10 resolve: quanto mais trechos melhor. Concorda?',['Sim','Não: mais ruído, latência, custo e “lost in the middle”; o orçamento corta de qualquer forma','Sim, com rerank'],1,'Recall versus foco.'),
  explica:'<b>top-k</b> e <b>score mínimo</b> definem o que é recuperado; o <b>orçamento</b> limita o que vai ao modelo. <b>Reranking</b> recupera mais (top-20) e reordena com cross-encoder. Score mínimo alto demais gera recusas falsas.',
  reteste:Q('hit@20 alto, hit@3 baixo. O que tentar?',['Score mínimo maior','Reranking','Chunk maior'],1,'O certo está lá, só fora do topo.'),
  tarefa:{texto:'Partindo da busca estreita, faça <b>12 respostas</b> com acerto <b>≥ 85%</b> e no máximo <b>2 recusas falsas</b>.',setup:{topk:1,scoreMin:.65,orc:2000,carga:12},
   check:P=>okPct(P,12)&&(P.c.rf||0)<=2,dica:'Volte o score mínimo para ~0,45, suba top-k (ou ligue rerank) e dê orçamento. Reinicie.',ok:'A fonte chega ao modelo.'}},
 {id:'citacao',nome:'Citação e confiança',curto:'Citação',
  main:Q('O modelo escreve a citação. O que pode aparecer?',['Nada','Normas inexistentes','Só documentos'],1,'Texto plausível inclui referências.',
   {setup:{citaCodigo:false,teto:false,carga:12},rotulo:'modelo cita',ate:P=>(P.c.citInv||0)>=1,tempo:14,resultado:P=>`${P.c.citInv||0} inventadas.`}),
  nar:Q('trechosUsados: [7] com 4 trechos. Resultado?',['Cita o 7','Id descartado; sem fontes; no máximo MEDIA','Cita todos'],1,'Nunca “todos os trechos”.'),
  devil:Q('O score do retrieval deveria elevar a confiança quando alto. Concorda?',['Sim','Não: separa mal certo e errado (0,67 × 0,61); só limita','Sim, acima de 0,6'],1,'Teto, nunca piso.'),
  explica:'O modelo aponta <b>ids</b>; o código monta <b>referência + dispositivo</b> dos metadados e descarta ids inválidos. Confiança final = <b>mín(declarada, teto pelo score)</b>: ≥ 0,70 ALTA, ≥ 0,55 MEDIA.',
  reteste:Q('Melhor score citado 0,62, declarada ALTA. Final?',['ALTA','MEDIA','BAIXA'],1,'Teto MEDIA.'),
  tarefa:{texto:'Faça <b>12 respostas</b> com acerto <b>≥ 85%</b>, <b>zero</b> citações inventadas e <b>zero</b> ALTA indevida.',setup:{citaCodigo:false,teto:false,carga:12},
   check:P=>okPct(P,12)&&!(P.c.citInv)&&!(P.c.indev),dica:'Citação pelo código e confiança limitada pelo score. Reinicie.',ok:'Fonte verificável, confiança honesta.'}},
 {id:'abstencao',nome:'Abstenção e falhas típicas',curto:'Abstenção',
  main:Q('40% sem fonte e sem falha fechada. O que acontece?',['“Não sei”','Responde sem base','Erro'],1,'O modelo tende a responder.',
   {setup:{abster:false,semFonte:40,carga:12},rotulo:'sem falha fechada',ate:P=>(P.c.aluc||0)>=2,tempo:12,resultado:P=>`${P.c.aluc||0} sem base.`}),
  nar:Q('Qual a diferença entre “não encontrei” e “fora de escopo”?',['Nenhuma','Não encontrei: pergunta válida sem resposta no corpus; fora de escopo: o assistente não deve responder','Só o texto'],1,'A v3 classifica escopo antes.'),
  devil:Q('Falha fechada só tem vantagens. Concorda?',['Sim','Não: retrieval ruim vira recusa falsa; precisa medir as duas taxas','Sim, sempre'],1,'Trade-off entre inventar e recusar.'),
  explica:'<b>Falha fechada</b>: sem trechos enviados ou contextoSuficiente falso → “Não encontrei isso nas normas consultadas.”, BAIXA, sem fontes. Falha do banco degrada para “sem contexto”. Falhas típicas do RAG: corpus sujo, chunk ruim, fonte que não chega, citação inventada, confiança autodeclarada, recusa falsa.',
  reteste:Q('A busca caiu (banco fora). O que o usuário recebe?',['503','“Não encontrei” com log ERROR','Resposta de memória'],1,'Degradação, não queda.'),
  tarefa:{texto:'Com <b>50% de perguntas sem fonte</b>, faça <b>12 respostas</b> com <b>zero</b> respostas sem base.',setup:{abster:false,semFonte:50,carga:12},restricao:c=>c.semFonte>=50,
   check:P=>(P.c.resp||0)>=12&&!(P.c.aluc),dica:'Ligue a falha fechada e reinicie.',ok:'Sem base, sem resposta.'}}],

diagnostico:[
 Q('Um PDF consolidado traz três redações do mesmo inciso. Antes de indexar você…',['Indexa tudo','Mantém só a vigente','Indexa só a primeira','Não sei'],1,'',{skill:'ingestao'}),
 Q('Para normas, a melhor unidade de chunk é…',['N caracteres','O artigo/dispositivo','A página','Não sei'],1,'',{skill:'chunking'}),
 Q('O trecho certo está no top-20 mas não no top-3. Você tenta…',['Score mínimo maior','Reranking','Chunk maior','Não sei'],1,'',{skill:'retrieval'}),
 Q('Quem deve montar a citação exibida ao usuário?',['O modelo','O código, pelos metadados','O usuário','Não sei'],1,'',{skill:'citacao'}),
 Q('Sem contexto suficiente, o assistente deve…',['Responder de memória','Dizer que não encontrou','Pedir outro modelo','Não sei'],1,'',{skill:'abstencao'})],

final:{pergunta:Q('Palco: sem limpeza, chunk fixo gigante, busca estreita, modelo citando e sem falha fechada. O que corrigir <b>primeiro</b>?',['Reranking','O que gera resposta errada com cara de certa: limpeza, citação pelo código e falha fechada; depois chunking e retrieval','Só o chunking','Trocar o modelo'],1,'Primeiro o que engana o usuário; depois o que melhora o acerto.',
  {setup:{limpeza:false,estrutura:false,tam:3500,topk:1,scoreMin:.65,orc:2000,citaCodigo:false,teto:false,abster:false,semFonte:30},rotulo:'RAG em pane',tempo:5}),
 tarefa:{texto:'Recupere: <b>12 respostas</b>, acerto <b>≥ 85%</b>, e <b>zero</b> em: sem base, revogadas, citações inventadas e ALTA indevida.',
  setup:{limpeza:false,estrutura:false,tam:3500,topk:1,scoreMin:.65,orc:2000,citaCodigo:false,teto:false,abster:false,semFonte:30,carga:12},
  check:P=>okPct(P,12)&&!(P.c.aluc)&&!(P.c.revog)&&!(P.c.citInv)&&!(P.c.indev),dica:'Preset “Projeto (F2)” resolve quase tudo; rerank ajuda. Reinicie.',ok:'RAG confiável de ponta a ponta.'}},

casos:[
 {tipo:'grupo',titulo:'Cases',blocos:[{tipo:'acordeao',intro:'Cases marcados “projeto” são do projeto pessoal; os outros são hipotéticos.',itens:[
  ['Case 1 · Manual de RH em PDF (hipotético)','<p><b>Contexto.</b> Manual de 80 páginas com capítulos e seções. <b>Problema.</b> Chunks de tamanho fixo cortam políticas ao meio. <b>Objetivo.</b> Respostas citando a seção.</p><ol><li>Extrair títulos de seção.</li><li>Um chunk por seção, com o título no cabeçalho.</li><li>Seções longas divididas por subtítulo.</li></ol><p><b>Resultado.</b> Citações por seção. <b>Aprendizado.</b> Use a estrutura que o documento já tem.</p>'],
  ['Case 2 · Bot de documentação de API (hipotético)','<p><b>Problema.</b> O bot inventa parâmetros que não existem. <b>Objetivo.</b> Responder só com a documentação e linkar a página.</p><ol><li>Chunk por seção com URL nos metadados.</li><li>Prompt: só os trechos.</li><li>Link montado pelo código a partir do trecho usado.</li><li>“Não encontrei” quando não houver trecho.</li></ol><p><b>Aprendizado.</b> Citação pelo código é barata e elimina uma classe de alucinação.</p>'],
  ['Case 3 · IN 138 consolidada (projeto)','<p><b>Contexto.</b> PDF oficial com redações antigas empilhadas. <b>Problema.</b> Retrieval trazia “84” e “96” parcelas. <b>Objetivo.</b> Só a redação vigente no índice.</p><ol><li>Árvore de dispositivos.</li><li>Irmãos com mesmo rótulo: fica o último.</li><li>Nota de alteração derruba o nó e os filhos.</li><li>Teste de caracterização contra o PDF real.</li></ol><p><b>Resultado.</b> Art. 36, II com alíneas e itens vigentes conferidos em teste. <b>Aprendizado.</b> Higiene do corpus é parte do produto.</p>'],
  ['Case 4 · A pergunta dos 108 meses (projeto)','<p><b>Contexto.</b> “Qual o prazo máximo do consignado INSS?” <b>Problema.</b> Sem RAG, o modelo respondia de memória (84 ou 96). <b>Objetivo.</b> Resposta atual citando o artigo.</p><ol><li>Corpus limpo de redações superadas.</li><li>Retrieval por estrutura acha o artigo da IN 138.</li><li>Modelo responde com o trecho e indica o id.</li><li>Fonte montada pelo código; confiança limitada pelo score.</li></ol><p><b>Resultado.</b> Correção em norma 1,18 → 2,09. Smoke ponta a ponta com o modelo real ainda pendente.</p>'],
  ['Case 5 · Base com 50 mil documentos heterogêneos (hipotético)','<p><b>Contexto.</b> Wiki, PDFs, tickets e planilhas num RAG. <b>Problema.</b> Um chunker só não serve; reprocessar tudo é caro. <b>Restrições.</b> Formatos variados, atualização diária.</p><ol><li>Chunker por tipo de documento atrás de uma porta.</li><li>Hash de conteúdo para reprocessar só o que mudou.</li><li>Ids determinísticos e upsert.</li><li>Avaliação de retrieval por tipo de documento.</li><li>Fila para documentos que falharam na extração.</li></ol><p><b>Alternativas.</b> Chunking semântico por embeddings. <b>Aprendizado.</b> Ingestão é pipeline de dados: idempotência e observabilidade.</p>'],
  ['Case 6 · Base regulatória com versões (hipotético)','<p><b>Contexto.</b> Responder conforme a norma vigente na data do contrato, não a de hoje. <b>Restrições.</b> Normas com histórico, auditoria.</p><ol><li>Metadados de vigência (início e fim).</li><li>Data de referência extraída da pergunta ou do contrato.</li><li>Filtro de vigência pela data.</li><li>Citação com a versão.</li><li>Integração com o motor, que versiona parâmetros por data.</li></ol><p><b>Alternativas.</b> Índices separados por ano. <b>Aprendizado.</b> Validade temporal é metadado de primeira classe.</p>']]}]},
 {tipo:'grupo',titulo:'Números e decisões do projeto',blocos:[
  {tipo:'tabela',titulo:'Estrutura × tamanho fixo (22 perguntas, bge-m3)',head:['Métrica','estrutura','tamanho fixo'],rows:[['Chunks vigentes','168','172'],['hit@3 documento','1,000','0,955'],['MRR documento','0,871','0,890'],['hit@3 artigo','0,591','0,091'],['MRR artigo','0,448','0,109']],nota:'Empate prático no documento; vitória clara no artigo, que é o que a citação precisa.'},
  {tipo:'tabela',titulo:'Efeito do RAG nas evals (50 perguntas)',head:['Métrica','F1 sem RAG','F2 com RAG'],rows:[['hit@k documento / artigo','0 / 0','0,65 / 0,50'],['Correção (1–3)','1,42','1,60'],['Correção em norma','1,18','2,09'],['Fidelidade (1–3)','1,58','2,06'],['Latência p50','6,9 s','9,8 s']]},
  {tipo:'tabela',titulo:'Calibração inicial dos limiares',head:['Parâmetro','Valor','Por quê'],rows:[['score-minimo','0,45','abaixo disso o trecho é ruído'],['score-media','0,55','melhor citado abaixo: BAIXA'],['score-alta','0,70','só a partir daqui pode ser ALTA']],nota:'Valores iniciais; recalibrar com juiz e dataset maior.'},
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Em vez de','Por quê'],rows:[['Estrutura como padrão','tamanho fixo','Citação por artigo; 59% × 9% de artigo certo no top-3.'],['jsoup direto','leitor jsoup do Spring AI','Controle fino para descartar texto riscado.'],['Regex + teste de caracterização','parser formal de normas','Suficiente para o corpus; o teste quebra se o PDF mudar.'],['Fora de vigor no catálogo, fora do retrieval','apagar do corpus','Mantém histórico e evita citar norma caducada.'],['Score só limita a confiança','usar o score para elevar','Separação fraca (0,67 × 0,61).'],['Citação pelo código','modelo escreve a fonte','Impossível inventar norma.'],['Retrieval que falha não derruba a pergunta','503','Melhor “não encontrei” que indisponibilidade.'],['Teto de caracteres no código','confiar no topK','Garante o orçamento (num_ctx).']]},
  {tipo:'lista',titulo:'Lições',itens:['O Anexo II virou um chunk gigante com embedding diluído; a pergunta sobre a espécie 031 não o encontrava.','Itens antigos sem redação vigente com o mesmo rótulo (renumeração) podem sobrar: limite documentado da heurística.','Recusas falsas no escopo: BPC, bloqueio inicial e margem de 2026 voltaram “não encontrei”: documento certo fora do top-k ou contexto julgado insuficiente.','Cálculo e elegibilidade não melhoram com RAG: dependem do motor e das tools.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['Indexar o histórico junto','Normas consolidadas trazem redações revogadas.','alto'],['Chunk sem cabeçalho','“II - 35% para empréstimo” sozinho não diz de qual norma é.','médio'],['Tabela inteira num chunk','Vetor diluído, nunca é o top-1.','médio'],['Reingestão que apaga antes de inserir','Janela em que a busca não acha nada.','médio'],['Confiar na quebra de linha do PDF','Falsos inícios de parágrafo.','médio'],['Modelo escrevendo a citação','Normas plausíveis e inexistentes.','alto'],['Contexto demais','Ruído, latência; o modelo se perde.','médio'],['Confiança autodeclarada','Modelos pequenos dizem ALTA com facilidade.','alto'],['“Não encontrei” antes do escopo','Fora de escopo virava “não encontrei”.','médio'],['Avaliar só a resposta final','Sem hit@k não se sabe se o erro foi da busca ou do modelo.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Chunks pequenos','Precisão e citação','Perde contexto; mais chunks no prompt'],['Chunks grandes','Contexto completo','Vetor diluído, mais tokens'],['Overlap alto','Não perde frase na fronteira','Mais armazenamento e repetição'],['Score mínimo alto','Menos ruído','Mais “não encontrei” indevidos'],['topK maior','Mais recall','Mais tokens, latência e confusão'],['Falha fechada','Não inventa','Recusa perguntas que poderia responder'],['Reranking','Top-1 melhor','Latência e custo de mais uma chamada']]},
  {tipo:'tabela',titulo:'Estratégias de chunking',head:['','Tamanho fixo','Por estrutura','Semântico','Hierárquico'],rows:[['Como corta','N caracteres/tokens','Seções do documento','Onde o assunto muda','Pai (seção) e filhos (parágrafos)'],['Precisa de parser','Não','Sim','Não (usa embeddings)','Sim'],['Citação precisa','Não','Sim','Parcial','Sim'],['No projeto','Sim (comparação)','Sim (padrão)','Não','Não']]},
  {tipo:'tabela',titulo:'Sem RAG × RAG × RAG com reranking',head:['','Sem RAG','RAG (projeto)','RAG + reranking'],rows:[['Fonte','Nenhuma','Metadados do trecho','Metadados do trecho'],['Atualização','Novo modelo','Reingestão','Reingestão'],['Latência','Menor','+ busca e contexto','+ chamada de rerank'],['Top-1 correto','—','77% (doc)','Tende a subir']]}]},
 {tipo:'grupo',titulo:'Quiz, prática e modos',blocos:[
  {tipo:'revelar',titulo:'Quiz dos labs anteriores',itens:QUIZ.map(r=>({q:r[0],partes:[['Resposta.',r[1][r[2]]],['Por quê.',r[3],'mid']]}))},
  {tipo:'revelar',titulo:'Prática e decisão',itens:[
   {q:'Como você faria chunking de um contrato com cláusulas numeradas (1, 1.1, 1.1.1)?',partes:[['Uma resposta possível.','Árvore de cláusulas; um chunk por cláusula de segundo nível com o título da cláusula pai no cabeçalho; cláusulas longas divididas por subitens; dispositivo nos metadados (“cláusula 4.2”); avaliação com perguntas que citam cláusulas.']]},
   {q:'Proponha um experimento para calibrar score-alta.',partes:[['Uma resposta possível.','Rodar a eval com juiz, registrar o melhor score citado e a nota de correção, e escolher o limiar que maximiza a precisão das respostas marcadas ALTA (ex.: ≥ 90% com nota 3). Revisar a cada troca de modelo de embedding.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: mostre linha por linha como RedacoesSuperadas monta a árvore num artigo com alíneas.','Microscópio: mostre o prompt final exato com 3 trechos e a pergunta.','Falhas: me dê três textos que fazem o chunker por estrutura errar.','Falhas: introduza um trecho com instrução maliciosa no corpus e mostre o que cada camada faz.','Arquiteto: ingestão de 200 mil PDFs com atualização diária e auditoria.','Arquiteto: RAG que responde conforme a data de um contrato.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Extração de texto · metadados · embeddings'],['Dependentes','Limpeza do corpus · chunking por estrutura · overlap · grounding · citação por metadados · abstenção'],['Avançados','Ingestão idempotente e incremental · chunking hierárquico · reranking · busca híbrida · confiança calibrada · RAG temporal'],['Labs relacionados','Embeddings · Prompt e contexto · Evals · Saída estruturada']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Chunk','Trecho indexado individualmente.'],['Overlap','Sobreposição entre chunks consecutivos.'],['Dispositivo','Parte citável de uma norma: artigo, parágrafo, inciso, alínea.'],['Upsert','Inserir ou atualizar se já existir.'],['Teste de caracterização','Teste que fixa o comportamento atual sobre um dado real.'],['RAG','Recuperar trechos e gerar com base neles.'],['Grounding','Resposta apoiada no contexto.'],['Abstenção','Responder que não sabe.'],['Reranking','Reordenar candidatos com um modelo mais preciso.'],['Lost in the middle','Tendência de ignorar informação no meio de contextos longos.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.spring.io/spring-ai/reference/api/etl-pipeline.html">Spring AI — ETL Pipeline</a>','<a href="https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html">Spring AI — Retrieval Augmented Generation</a>','<a href="https://jsoup.org/">jsoup</a>','<a href="https://pdfbox.apache.org/">Apache PDFBox</a>','<a href="https://arxiv.org/abs/2005.11401">Lewis et al. — RAG (2020)</a>','<a href="https://arxiv.org/abs/2307.03172">Liu et al. — Lost in the Middle</a>']}]
};

/* ---------- Lab livre: bancada de chunking + simulador do service (labs anteriores) ---------- */
const RAW=`Art. 1º Esta Instrução Normativa estabelece procedimentos para a consignação de descontos de empréstimos nos benefícios previdenciários.
Art. 5º Os descontos de que trata esta Instrução observarão os seguintes limites:
I - o total das consignações não excederá 45% do valor do benefício;
II - 35% destinados exclusivamente a empréstimo pessoal;
III - 5% destinados a cartão de crédito consignado;
IV - 5% destinados a cartão consignado de benefício.
§ 1º A margem é apurada sobre o valor bruto do benefício, deduzidos os descontos obrigatórios.
§ 2º Página 3 de 41
Art. 6º O contrato de empréstimo observará as seguintes condições:
I - prazo de até 84 parcelas mensais; (Redação dada por norma anterior)
I - prazo de até 96 parcelas mensais; (Alterado por norma posterior)
I - prazo de até 108 parcelas mensais e sucessivas;
II - taxa de juros não superior ao teto fixado pelo Conselho Nacional de Previdência Social;
§ 1º O primeiro desconto poderá ocorrer em até três meses após a contratação.
§ 2º É vedada a cobrança de tarifa de abertura de crédito.
Art. 7º O benefício ficará bloqueado para novas consignações por 90 dias a partir da data de despacho do benefício.`;
const PQ=[['Qual o prazo máximo de parcelas do empréstimo?','108 parcelas'],['Qual o limite para cartão de crédito consignado?','5% destinados a cartão de crédito'],['Quando começa o primeiro desconto?','três meses'],['Por quanto tempo o benefício fica bloqueado?','90 dias']];
const LAB_RX=/^(Art\. \d+º|§ \d+º|[IVX]+ -)/;
function limpar(t){const L=t.split('\n').filter(l=>!/P[aá]gina \d+ de \d+/.test(l)),o=[];for(let i=0;i<L.length;i++){const lab=(L[i].match(LAB_RX)||[])[0],nx=(L[i+1]||'').match(LAB_RX);if(/\((Alterad|Revogad|Redação dada)/.test(L[i])&&nx&&nx[0]===lab)continue;o.push(L[i])}return o.join('\n')}
function cortar(t,st){if(st.mode==='fixo'){const r=[];for(let i=0;i<t.length;i+=st.size-st.ov){r.push({t:t.slice(i,i+st.size),d:'documento (trecho '+(r.length+1)+')'});if(i+st.size>=t.length)break}return r}
 const r=[];t.split(/\n(?=Art\. )/).forEach(a=>{const art=(a.match(/^Art\. (\d+º)/)||[,'?'])[1];if(a.length<=st.size){r.push({t:a,d:'art. '+art});return}
  const ls=a.split('\n'),inc=ls.filter(l=>/^[IVX]+ -/.test(l)),par=ls.filter(l=>/^§/.test(l));
  if(inc.length){const ro=inc.map(l=>l.split(' ')[0]);r.push({t:[ls[0],...inc].join('\n'),d:`art. ${art}, ${ro[0]}${ro.length>1?' a '+ro[ro.length-1]:''}`})}
  par.forEach(p=>r.push({t:ls[0].slice(0,60)+'…\n'+p,d:`art. ${art}, ${p.slice(0,4)}`}))});return r}
const stem=w=>w.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/(s|es)$/,'');
const terms=s=>(s.match(/[\wÀ-ú]+/g)||[]).filter(w=>w.length>3).map(stem);
const SC={'Boa fonte':[['IN 138 — art. 5º, V',.74,1400],['Lei 10.820 — art. 6º, § 5º',.66,1800],['IN 138 — art. 6º',.58,2600],['Res. CNPS 1.368 — art. 1º',.49,900],['IN 207 — art. 2º',.41,3200]],
 'Fonte fraca':[['IN 138 — art. 5º, V',.57,1400],['Lei 10.820 — art. 6º',.55,4800],['IN 213 — art. 3º',.52,2100],['IN 204 — art. 1º',.47,2600],['Res. CMN 5.057 — art. 4º',.44,3000]],
 'Sem fonte':[['IN 138 — art. 1º',.48,1200],['IN 207 — art. 5º',.44,2000],['Lei 10.820 — art. 1º',.43,1500],['IN 138 — Anexo II',.41,900],['Res. CNPS 1.368',.40,800]]};
window.TEMA.labExtra=function(box,{el,H,codeBlock}){
 const seg=(opts,cur,on)=>{const w=el('div',{class:'row'});opts.forEach(([v,l])=>{const b=el('button',{class:'seg'+(v===cur?' on':''),on:{click:()=>{w.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');on(v)}}},l);w.append(b)});return w};
 const rng=(lab,min,max,step,v,fmt,on)=>{const val=el('b',null,fmt(v));const i=el('input',{type:'range',min,max,step,value:v,style:'width:100%','aria-label':lab});i.addEventListener('input',()=>{val.textContent=fmt(+i.value);on(+i.value)});return el('label',{class:'stack'},el('span',null,lab+' ',val),i)};
 const chk=(lab,v,on)=>{const i=el('input',{type:'checkbox'});i.checked=v;i.addEventListener('change',()=>on(i.checked));return el('label',{style:'display:flex;gap:8px;align-items:center;min-height:44px'},i,H('span',null,lab))};
 /* bancada de chunking */
 const st={mode:'estrutura',size:300,ov:60,clean:true,q:0},out=el('div',{class:'stack'});
 const run=()=>{const t=st.clean?limpar(RAW):RAW,cs=cortar(t,st),q=PQ[st.q],qt=new Set(terms(q[0]));
  const sc=cs.map((c,i)=>[i,terms(c.t).filter(w=>qt.has(w)).length]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]),top=sc[0][0],c=cs[top],has=c.t.includes(q[1]),stale=/84 parcelas|96 parcelas/.test(c.t)&&st.q===0;
  out.replaceChildren(H('p',null,`<b>${cs.length}</b> chunks · top-1 ${has?'<b>contém</b>':'<b>não contém</b>'} a resposta · cita: <b>${st.mode==='estrutura'?c.d:'só o documento'}</b>`),
   stale?H('div','callout warn','O trecho recuperado traz redações antigas (84 e 96 parcelas). Sem limpeza, o modelo pode responder o valor revogado.'):null,
   ...cs.map((x,i)=>el('div',{class:'well',style:i===top?'border:2px solid var(--blue)':'opacity:.75'},el('p',{class:'kicker'},'#'+(i+1)+' · IN fictícia — '+x.d+(i===top?' · top-1':'')),codeBlock(x.t))))};
 box.append(H('h3',null,'Bancada de chunking'),H('p','muted','Simulação: norma fictícia no formato das instruções do INSS; a busca aqui conta palavras em comum, para isolar o efeito do corte (no projeto é embedding).'),
  seg([['estrutura','Por estrutura'],['fixo','Tamanho fixo']],st.mode,v=>{st.mode=v;run()}),
  rng('Tamanho máximo (caracteres)',120,600,20,st.size,v=>String(v),v=>{st.size=v;run()}),rng('Sobreposição (só tamanho fixo)',0,150,10,st.ov,v=>String(v),v=>{st.ov=v;run()}),
  chk('Limpar redações superadas e rodapés (RedacoesSuperadas)',true,v=>{st.clean=v;run()}),
  seg(PQ.map((q,i)=>[i,q[0]]),0,v=>{st.q=+v;run()}),out);run();
 /* simulador do service */
 const sv={s:'Boa fonte',k:5,min:.45,med:.55,alta:.70,bud:9000,suf:true,used:[0],dec:'ALTA',fora:false},res=el('div',{class:'stack'}),usedBox=el('div',{class:'stack'});
 const lvl={ALTA:3,MEDIA:2,BAIXA:1},nm=['','BAIXA','MEDIA','ALTA'];
 const go=()=>{const rec=SC[sv.s].slice(0,sv.k).map((t,i)=>({id:i+1,ref:t[0],s:t[1],len:t[2]}));let acc=0;const env=[];
  rec.forEach(t=>{t.ok=t.s>=sv.min;if(t.ok&&acc+t.len<=sv.bud){acc+=t.len;env.push(t);t.sent=true}else t.sent=false});
  usedBox.replaceChildren(...rec.map((t,i)=>chk(`id ${t.id} · ${t.ref}${t.sent?'':' (não enviado)'}`,sv.used.includes(i),v=>{sv.used=v?[...sv.used,i]:sv.used.filter(x=>x!==i);go()})));
  const steps=[[`${rec.length} recuperados · ${rec.filter(t=>t.ok).length} acima de ${sv.min.toFixed(2)} · ${env.length} enviados (${acc} car.)`,'']];let resp,conf,fontes=[];
  const us=sv.used.map(i=>rec[i]).filter(t=>t&&t.sent),inv=sv.used.length-us.length;
  if(sv.fora){resp='Essa pergunta está fora do que consigo responder.';conf='BAIXA';steps.push(['foraDeEscopo tem prioridade: recusa fixa','fail'])}
  else if(!env.length||!sv.suf){resp='Não encontrei isso nas normas consultadas.';conf='BAIXA';steps.push([!env.length?'nenhum trecho enviado: falha fechada':'contextoSuficiente=false: falha fechada','fail'])}
  else{resp='(texto gerado pelo modelo a partir dos trechos)';if(inv)steps.push([`${inv} id(s) inválido(s) ou não enviado(s) descartado(s)`,'mid']);
   if(!us.length){conf=nm[Math.min(lvl[sv.dec],2)];steps.push(['trechosUsados vazio: sem fontes, confiança no máximo MEDIA','mid'])}
   else{fontes=us.map(t=>t.ref);const b=Math.max(...us.map(t=>t.s)),teto=b>=sv.alta?3:b>=sv.med?2:1,f=Math.min(teto,lvl[sv.dec]);conf=nm[f];steps.push([`melhor score citado ${b.toFixed(2)} → teto ${nm[teto]}; declarada ${sv.dec}; final ${conf}`,f<lvl[sv.dec]?'mid':'ok'])}}
  res.replaceChildren(el('table',{class:'stack-t'},el('thead',null,el('tr',null,['id','trecho','score','estado'].map(x=>el('th',null,x)))),el('tbody',null,rec.map(t=>el('tr',null,el('td',{'data-l':'id'},String(t.id)),el('td',{'data-l':'trecho'},t.ref),el('td',{'data-l':'score'},t.s.toFixed(2)),el('td',{'data-l':'estado'},el('span',{class:'chip '+(t.sent?'ok':!t.ok?'fail':'mid')},t.sent?'enviado':!t.ok?'abaixo do mínimo':'fora do teto')))))),
   ...steps.map(([d,k])=>el('p',null,k?el('span',{class:'chip '+k},k==='ok'?'PASSOU':k==='mid'?'LIMITOU':'REPROVOU'):el('span',{class:'chip'},'APLICADO'),' '+d)),
   H('p','kicker','Resposta da API'),codeBlock(JSON.stringify({resposta:resp,fontes,confianca:conf,foraDeEscopo:sv.fora},null,2)))};
 box.append(H('h3',null,'Simulador do ResponderPerguntaService'),H('p','muted','Simulação: scores e tamanhos ilustrativos; as regras de corte, citação e confiança seguem o projeto.'),
  seg(Object.keys(SC).map(k=>[k,k]),sv.s,v=>{sv.s=v;sv.used=v==='Sem fonte'?[]:[0];go()}),
  el('details',null,el('summary',null,'Limiares (config/rag.yml)'),rng('topK',1,5,1,sv.k,String,v=>{sv.k=v;go()}),rng('score-minimo',.3,.7,.01,sv.min,v=>v.toFixed(2),v=>{sv.min=v;go()}),rng('score-media',.4,.8,.01,sv.med,v=>v.toFixed(2),v=>{sv.med=v;go()}),rng('score-alta',.5,.9,.01,sv.alta,v=>v.toFixed(2),v=>{sv.alta=v;go()}),rng('Teto de contexto',2000,12000,500,sv.bud,v=>v+' car.',v=>{sv.bud=v;go()})),
  H('p','kicker','O que o modelo devolveu'),chk('foraDeEscopo = true',false,v=>{sv.fora=v;go()}),chk('contextoSuficiente = true',true,v=>{sv.suf=v;go()}),
  seg([['ALTA','declarou ALTA'],['MEDIA','MEDIA'],['BAIXA','BAIXA']],'ALTA',v=>{sv.dec=v;go()}),H('p','kicker','trechosUsados (ids que o modelo diz ter usado)'),usedBox,res);go()};
})();
