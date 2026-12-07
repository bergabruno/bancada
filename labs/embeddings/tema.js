/* Tema: Embeddings e busca vetorial (migra o "Lab de Embeddings e Busca Vetorial"). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const pct=P=>P.c.resp?Math.round((P.c.rOk||0)/P.c.resp*100):0;
const NV=[168,10000,1000000,10000000],NVL=['168','10 mil','1 milhão','10 milhões'];
const DIM=[384,768,1024,3072],QD=[.90,.95,.97,.975];
const mem=c=>NV[c.nvet]*(DIM[c.dims]*4+(c.indice?c.m*16:0))/1e9;
const fmtMem=g=>g<.01?(g*1000).toFixed(1)+' MB':g<1?Math.round(g*1000)+' MB':g.toFixed(1)+' GB';
function recall(c){if(!c.indice||c.nvet===0)return 1;const lg=Math.log10(NV[c.nvet]);return 1-.6*Math.exp(-c.ef*c.m/(40*lg))}
function comps(c){return !c.indice?NV[c.nvet]:Math.min(NV[c.nvet],Math.round(c.ef*c.m*Math.log10(NV[c.nvet])))}
function lat(c){const d=DIM[c.dims]/1024;let v=0;if(c.vetor)v=!c.indice?NV[c.nvet]*DIM[c.dims]*2.5e-7:1+c.ef*c.m*Math.log10(NV[c.nvet])*d*.002;return Math.round((v+(c.bm25?5:0)+8)*10)/10}

function busca(P){const c=P.cfg,s=P.s;const exato=P.rand()<c.exatos/100;
 let pv=0,pb=0,lixo=false;
 if(c.vetor){pv=(exato?.55:QD[c.dims]);if(!c.metrica&&!c.normaliza)pv*=.55;pv*=recall(c);
  if(!c.mesmoModelo){if(c.filtro)pv=0;else{pv=.08;lixo=true}}}
 if(c.bm25)pb=exato?.97:.35;
 let r,why;const usouV=pv>=pb;
 if(!c.vetor&&!c.bm25){r='fail';why='nenhuma busca ligada'}
 else if(!c.mesmoModelo&&c.filtro&&!c.bm25){r='mid';why='filtro de modelo: nenhum vetor do modelo novo, top-k vazio'}
 else if(P.rand()<Math.max(pv,pb)){r='ok';why=exato?'achou o trecho com o número exato':'achou o trecho por significado'}
 else{r='fail';why=lixo&&usouV?'comparou vetores de modelos diferentes: resultado sem sentido':exato&&!c.bm25?'número/código literal: o vetor não separa “art. 6º” de “art. 9º”':!c.metrica&&!c.normaliza&&c.vetor?'produto interno sem normalizar: trecho longo venceu':recall(c)<.9?'HNSW parou num vizinho bom, não no certo':'trecho relevante ficou fora do top-k'}
 if(r==='ok'&&!c.filtro&&P.rand()<.3){r='fail';why='citou redação revogada (sem filtro de vigência)';P.count('revog')}
 if(r==='fail'&&lixo&&usouV)P.count('lixo');
 const L=lat(c);s.lastLat=L;s.ultima={exato,r,why};
 const fim=()=>{P.count('resp');if(r==='ok')P.count('rOk');else if(r==='mid')P.count('rMid');else P.count('rFail');if(exato){P.count('n_ex');if(r==='ok')P.count('ok_ex')}
  P.win('resp',r);P.log('busca',{r,exato,lat:L})};
 let pend=0;const junta=()=>{if(--pend>0)return;P.send('fusao','topk',r,fim)};
 if(c.vetor){pend++;P.send('perg','emb','ok',()=>P.send('emb','norm',c.normaliza?'ok':'mid',()=>{P.send('filtro','hnsw',c.filtro?'ok':'fail',null,{ring:true,r:4});
  P.send('norm','hnsw',c.mesmoModelo?'ok':'fail',()=>P.send('hnsw','fusao',usouV?r:'ok',junta))}))}
 if(c.bm25){pend++;P.send('perg','bm25',exato?'ok':'mid',()=>P.send('bm25','fusao',!usouV?r:'mid',junta))}
 if(!pend)fim()}
function indexa(P){P.send('trecho','emb','ok',()=>P.send('emb','norm','ok',()=>P.send('norm','pg','ok',()=>{P.s.idx++;P.send('pg','filtro','ok')})))}

const palco={
 nodes:[
  {id:'trecho',label:'Trecho',x:.1,y:.16},{id:'emb',label:'Embedder',x:.36,y:.16},{id:'norm',label:'Normaliza',x:.62,y:.16},{id:'pg',label:'pgvector',x:.88,y:.16},
  {id:'perg',label:'Pergunta',x:.1,y:.5},{id:'bm25',label:'BM25',x:.36,y:.5},{id:'hnsw',label:'HNSW',x:.62,y:.5},{id:'filtro',label:'Filtro',x:.88,y:.5},
  {id:'fusao',label:'Fusão',x:.62,y:.84},{id:'topk',label:'Top-k',x:.88,y:.84}],
 edges:[{from:'trecho',to:'emb'},{from:'emb',to:'norm'},{from:'norm',to:'pg'},{from:'perg',to:'emb',show:c=>c.vetor},{from:'norm',to:'hnsw',show:c=>c.vetor},
  {from:'pg',to:'filtro'},{from:'filtro',to:'hnsw'},{from:'hnsw',to:'fusao',show:c=>c.vetor},{from:'perg',to:'bm25',show:c=>c.bm25},{from:'bm25',to:'fusao',show:c=>c.bm25},{from:'fusao',to:'topk'}],
 defaults:{carga:8,exatos:20,vetor:true,bm25:false,nvet:0,dims:2,indice:true,m:16,ef:40,metrica:true,normaliza:true,filtro:true,mesmoModelo:true},
 controls:[
  {type:'range',key:'carga',label:'Perguntas por minuto',min:0,max:12},
  {type:'range',key:'exatos',label:'Perguntas com número/código exato',min:0,max:100,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'vetor',label:'Busca vetorial'},
  {type:'toggle',key:'bm25',label:'Busca lexical (BM25)'},
  {type:'range',key:'nvet',label:'Vetores no índice',min:0,max:3,fmt:v=>NVL[v]},
  {type:'range',key:'dims',label:'Dimensões do modelo',min:0,max:3,fmt:v=>DIM[v]},
  {type:'toggle',key:'indice',label:'Busca',onTxt:'aproximada (HNSW)',offTxt:'exata (compara tudo)'},
  {type:'range',key:'m',label:'HNSW m (ligações por nó)',min:4,max:48,step:4},
  {type:'range',key:'ef',label:'HNSW ef_search',min:4,max:200,step:4},
  {type:'toggle',key:'metrica',label:'Métrica',onTxt:'cosseno',offTxt:'produto interno'},
  {type:'toggle',key:'normaliza',label:'Normalizar vetores (norma 1)'},
  {type:'toggle',key:'filtro',label:'Filtro de metadados (vigente + modelo)'},
  {type:'toggle',key:'mesmoModelo',label:'Modelo',onTxt:'pergunta e índice iguais',offTxt:'pergunta no modelo novo'}],
 presets:[
  {label:'Projeto (168 trechos, bge-m3)',cfg:{}},
  {label:'Derrubar o filtro de vigência',cfg:{filtro:false}},
  {label:'Trocar o modelo sem reindexar',cfg:{mesmoModelo:false,filtro:false}},
  {label:'10 milhões, busca exata',cfg:{nvet:3,indice:false}},
  {label:'HNSW mal ajustado',cfg:{nvet:3,m:4,ef:4}},
  {label:'Produto interno sem normalizar',cfg:{metrica:false,normaliza:false}},
  {label:'Muitos números, só vetor',cfg:{exatos:70}}],
 counters:[
  {key:'acC',label:'Acerto',get:P=>P.c.resp?pct(P)+'%':'—',dep:['resp']},
  {key:'exC',label:'Números/códigos',get:P=>P.c.n_ex?Math.round((P.c.ok_ex||0)/P.c.n_ex*100)+'%':'—',dep:['resp']},
  {key:'latC',label:'Latência',get:P=>P.s.lastLat?P.s.lastLat+' ms':'—',dep:['resp']},
  {key:'memC',label:'Memória',get:P=>fmtMem(mem(P.cfg)),dep:['resp']},
  {key:'revog',label:'Revogadas citadas',tone:'fail'},
  {key:'lixo',label:'Modelos misturados',tone:'fail'}],
 windows:[{key:'resp',label:'Últimas buscas',size:10}],
 legend:[['ok','trecho certo no top-k'],['mid','top-k vazio / lexical'],['fail','errou, revogada ou lixo'],['mute','controle']],
 configNome:'V1__vector_store.sql + config/rag.yml (simulação)',
 init(){return {lastLat:0,idx:0,ultima:null}},
 tick(P){const c=P.cfg;if(c.carga>0)P.every('q',12/c.carga,()=>busca(P));P.every('idx',4,()=>indexa(P))},
 paint(P){const c=P.cfg,s=P.s,rc=recall(c);
  P.node('trecho',{st:'on',sub:NVL[c.nvet]});
  P.node('emb',{st:c.mesmoModelo?'on':'alert',sub:c.mesmoModelo?'bge-m3 · '+DIM[c.dims]:'2 modelos!'});
  P.node('norm',{st:c.normaliza?'on':c.metrica?'idle':'alert',sub:c.normaliza?'‖v‖ = 1':'sem normalizar'});
  P.node('pg',{st:'on',sub:fmtMem(mem(c))});
  P.node('perg',{st:c.carga?'on':'off',sub:s.ultima?(s.ultima.exato?'com número':'por sentido'):c.carga+'/min'});
  P.node('bm25',{st:c.bm25?'on':'off',sub:c.bm25?'palavras':'desligado'});
  P.node('hnsw',{st:!c.vetor?'off':!c.indice?(c.nvet>=2?'alert':'idle'):rc<.9?'mid':'on',sub:!c.vetor?'desligado':!c.indice?'exata · '+NVL[c.nvet]:'recall ~'+Math.round(rc*100)+'%'});
  P.node('filtro',{st:c.filtro?'on':'off',sub:c.filtro?'vigente+modelo':'sem filtro'});
  P.node('fusao',{st:c.vetor&&c.bm25?'on':'idle',sub:c.vetor&&c.bm25?'RRF':c.vetor?'só vetor':c.bm25?'só BM25':'nada'});
  P.node('topk',{st:(P.c.revog||P.c.lixo)?'alert':'idle',sub:'k = 5 · '+(s.lastLat||0)+' ms'})},
 configText(c){return [
  '-- V1__vector_store.sql + config/rag.yml (simulação didática)',
  'CREATE TABLE vector_store (id uuid, content text, metadata jsonb,',
  '  embedding vector('+DIM[c.dims]+'));   -- '+NVL[c.nvet]+' linhas',
  c.indice?'CREATE INDEX ON vector_store USING hnsw (embedding '+(c.metrica?'vector_cosine_ops':'vector_ip_ops')+')':'-- sem índice: busca exata (seq scan)',
  '  WITH (m = '+c.m+', ef_construction = 64);',
  'SET hnsw.ef_search = '+c.ef+';',
  'rag:',
  '  metrica: '+(c.metrica?'cosseno   # <=>':'produto interno   # <#>'),
  '  normalizar_embeddings: '+c.normaliza,
  '  filtro: '+(c.filtro?"vigente = true AND modelo_embedding = 'bge-m3'":'nenhum'),
  '  modelo_da_pergunta: '+(c.mesmoModelo?'bge-m3 (igual ao índice)':'modelo-novo (índice ainda em bge-m3)'),
  '  busca_vetorial: '+c.vetor,
  '  busca_lexical_bm25: '+c.bm25+(c.vetor&&c.bm25?'   # fusão RRF':''),
  '  top_k: 5',
  '# perguntas: '+c.exatos+'% com número/código exato'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.ultima)t.push(`Última busca (${s.ultima.exato?'com número/código':'por significado'}): <b>${s.ultima.r==='ok'?'acertou':s.ultima.r==='mid'?'top-k vazio':'errou'}</b>, ${s.ultima.why}.`);
  t.push(`Cada busca compara a pergunta com <b>${comps(c).toLocaleString('pt-BR')}</b> vetores (de ${NVL[c.nvet]}) em ~<b>${lat(c)} ms</b>; índice ocupa ~${fmtMem(mem(c))}.`);
  if(c.vetor&&c.indice&&c.nvet>0)t.push(`Recall estimado do HNSW: <b>${Math.round(recall(c)*100)}%</b>.`);
  if(P.c.resp)t.push(`Acerto: <b>${pct(P)}%</b> em ${P.c.resp} buscas.`);
  if(!c.metrica&&!c.normaliza)t.push('Produto interno em vetores sem normalizar mede também o tamanho: trechos longos ganham.');
  return t.join(' ')}
};

/* ---------- conteúdo migrado ---------- */
const CON=[
 ['Embedding','Representação de um texto como vetor denso de números reais.','O modelo é treinado para que pares de textos com significado parecido tenham vetores próximos e pares diferentes fiquem longe (aprendizado contrastivo). O vetor resume o texto inteiro, por isso trechos muito longos e misturados ficam “diluídos”.','Coordenadas GPS de ideias: Rio e Niterói ficam perto, Rio e Manaus longe, mesmo sem palavras em comum.','bge-m3: “margem consignável” × “limite de desconto INSS” = 0,58; × “receita de bolo” = 0,35.','Busca por significado, não por palavra exata. O tamanho do chunk muda a qualidade do vetor (lab RAG).'],
 ['Similaridade de cosseno','cos(θ) = (A·B) ÷ (|A|·|B|).','Ignora o tamanho dos vetores e olha só a direção. No pgvector, <code>&lt;=&gt;</code> devolve a distância de cosseno (1 − similaridade). Valores absolutos variam por modelo: 0,6 pode ser ótimo num e fraco noutro.','Comparar a direção de duas setas, não o comprimento.','Projeto: top-1 com documento certo tem mediana 0,67; top-1 errado 0,61; perguntas sem fonte 0,53. Separação fraca.','Padrão para embeddings de texto.'],
 ['Normalização e produto interno','Normalizar = dividir o vetor pela sua norma, deixando comprimento 1.','Com vetores normalizados, produto interno = cosseno, e o produto interno é mais barato (<code>&lt;#&gt;</code> no pgvector devolve o negativo). Sem normalizar, o produto interno favorece vetores “grandes”. Muitos modelos já devolvem vetores normalizados; confira no model card.','Comparar receitas pela proporção dos ingredientes, não pelo tamanho da panela.','v = [3, 4] → ‖v‖ = 5 → v̂ = [0,6; 0,8].','Sempre que usar produto interno ou misturar fontes de vetores.'],
 ['Dimensões','Quantos números tem cada vetor (384, 768, 1.024, 3.072…).','Mais dimensões podem capturar mais nuance, mas custam memória (dims × 4 bytes por vetor em float32) e tempo de comparação. Alguns modelos permitem truncar dimensões (Matryoshka) ou quantizar (halfvec, binário) com pouca perda: meça.','Resolução de uma foto: mais pixels, arquivo maior.','1 milhão × 1.024 dims ≈ 4,1 GB só de vetores; × 3.072 ≈ 12,3 GB.','Ao dimensionar banco e escolher modelo.'],
 ['Busca exata × aproximada (ANN)','Exata compara a consulta com todos os vetores. Aproximada usa um índice para comparar com poucos, aceitando errar às vezes.','Com milhões de vetores, a busca exata fica lenta. Índices ANN trocam um pouco de recall por muita velocidade. Com 168 chunks, a busca exata seria instantânea; o índice é aprendizado e preparo para crescer.','Procurar um livro lendo todas as estantes × ir direto à seção certa pelo catálogo.','10 milhões × 1.024: exata ≈ segundos; HNSW ≈ dezenas de ms.','ANN a partir de dezenas de milhares de vetores.'],
 ['HNSW','Hierarchical Navigable Small World: grafo em camadas onde cada vetor se liga aos vizinhos próximos.','A busca começa numa camada esparsa (saltos longos) e desce para camadas densas, sempre andando para o vizinho mais perto. Parâmetros: <code>m</code> (ligações por nó) e <code>ef_construction</code>/<code>ef_search</code> (candidatos mantidos). Mais = mais recall, mais memória e tempo. No pgvector, padrões m=16, ef_construction=64, ef_search=40 (confira a versão).','Viajar de avião até a capital, de ônibus até a cidade e a pé até a rua.','<code>CREATE INDEX ... USING hnsw (embedding vector_cosine_ops)</code> na migration V1__vector_store.sql.','Padrão moderno de ANN; o pgvector também oferece IVFFlat.'],
 ['Busca híbrida','Combinar busca lexical (BM25/full-text) e vetorial, fundindo os rankings.','Vetores capturam sinônimos; BM25 acerta números, siglas e códigos literais (“art. 6º”, “espécie 87”, “108 parcelas”). Fusão comum: Reciprocal Rank Fusion, score = Σ 1/(k + posição), k≈60. No Postgres: tsvector + pgvector na mesma consulta.','Dois detetives: um entende o contexto, o outro confere a placa do carro.','“Quantas parcelas no art. 5º?”: o BM25 acha “art. 5º”; o vetor acha “prazo”.','Corpora com números, códigos e jargão.'],
 ['Filtro por metadados','Restringir a busca a vetores com certos atributos.','O projeto filtra sempre: vigente = true, modelo_embedding = modelo atual e estrategia = estratégia configurada. Sem isso, normas revogadas ou vetores de outro modelo entram no resultado. Atenção: filtro muito seletivo com HNSW pode devolver menos que k (o pgvector 0.8 trouxe iterative index scans para isso).','Separar as gavetas antes de procurar.','WHERE metadata-&gt;&gt;\'vigente\'=\'true\'','Sempre que houver versões, permissões ou validade temporal.'],
 ['Versionamento de embeddings','Trocar o modelo de embedding exige recalcular todos os vetores.','Vetores do bge-m3 e de outro modelo vivem em espaços diferentes: compará-los não tem sentido. O projeto grava o modelo em cada vetor, filtra por ele e não apaga os vetores do modelo em uso ao reindexar com outro.','Coordenadas em dois mapas com projeções diferentes.','metadata.modelo_embedding = "bge-m3"','Antes de qualquer troca de modelo.']];
const QUIZ=[
 ['Dois textos sem nenhuma palavra em comum podem ter similaridade alta?',['Não, nunca','Sim, se falam da mesma coisa','Só em inglês','Só com HNSW'],1,'Embeddings capturam significado, não palavras.'],
 ['Você trocou o modelo de embedding mas não reindexou. O que acontece?',['Funciona igual','Resultados sem sentido, porque os espaços são diferentes','Erro de SQL','Fica mais rápido'],1,'Vetores de modelos diferentes não são comparáveis; o projeto filtra pelo modelo para evitar isso.'],
 ['Por que o HNSW pode não devolver o vizinho mais próximo?',['Bug do pgvector','Porque é uma busca aproximada e gulosa no grafo','Porque usa cosseno','Porque o vetor tem 1.024 dimensões'],1,'ANN troca um pouco de exatidão por velocidade; ef_search controla esse equilíbrio.'],
 ['O filtro <code>vigente = true</code> serve para:',['Acelerar o índice','Não recuperar normas revogadas','Mudar o modelo','Ordenar por data'],1,'Validade temporal é regra de negócio do RAG.'],
 ['Com 168 vetores, o índice HNSW é:',['Essencial','Dispensável para performance, útil como preparo para crescer','Obrigatório no pgvector','Prejudicial'],1,'Busca exata em 168 vetores é instantânea.']];
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));
const okPct=(P,n)=>(P.c.resp||0)>=n&&pct(P)>=85;

window.TEMA={
id:'embeddings',titulo:'Embeddings e busca vetorial',curto:'Embeddings',alvo:4,
premissa:'Nível assumido: intermediário. Migra o lab de Embeddings do projeto pessoal Assistente Consignado (bge-m3 + pgvector, normas públicas do INSS). Probabilidades, recall e latências do palco são didáticos; os scores de cosseno citados foram medidos no projeto.',
palco,
inicio:{titulo:'Um endereço no espaço de significados',
 lead:'Um embedding é um endereço no espaço de significados. Textos parecidos ganham endereços próximos; buscar é achar os vizinhos mais perto do endereço da pergunta. Um banco vetorial guarda esses vetores e responde “quais são os k mais parecidos com este?” rapidamente.',
 pontos:[['Por que existe','Busca por palavra-chave falha quando a pergunta usa outras palavras: o usuário diz “limite de desconto” e a norma diz “margem consignável”.'],
  ['Que problema resolve','Encontrar trechos relevantes de normas para uma pergunta em linguagem natural, em milissegundos, entre milhares (ou milhões) de trechos.'],
  ['Onde se usa','RAG, busca semântica, recomendação, deduplicação, agrupamento de tickets, cache semântico.'],
  ['O palco','Indexação: trecho → embedder → normaliza → pgvector. Consulta: pergunta → embedder → HNSW (com filtro) e, se ligado, BM25 → fusão → top-k.']]},
labIntro:'Mexa nos controles. O SQL e o rag.yml mudam junto. Abaixo, os dois experimentos do lab anterior: similaridade por significado e busca num grafo navegável.',

context:[
 {titulo:'Busca por significado',cfg:{exatos:0},texto:'168 trechos de normas, bge-m3, busca exata seria instantânea. A pergunta vira vetor no mesmo modelo e o pgvector devolve os vizinhos mais próximos, filtrando vigência e modelo.',olhe:'o token da pergunta passando pelo Embedder, Normaliza e HNSW até o Top-k, e o trecho novo sendo indexado em cima.',foco:['emb','hnsw','topk']},
 {titulo:'Números e códigos',cfg:{exatos:70},texto:'Quando a pergunta depende de “art. 6º” ou “espécie 87”, o vetor confunde números parecidos: eles ocupam quase o mesmo lugar no espaço de significados.',olhe:'o contador “Números/códigos” caindo.',foco:['hnsw']},
 {titulo:'Liga o BM25: busca híbrida',cfg:{exatos:70,bm25:true},texto:'BM25 acerta o literal; o vetor acerta o sinônimo. A fusão (RRF) junta os dois rankings.',olhe:'dois caminhos chegando na Fusão e o acerto subindo.',foco:['bm25','fusao']},
 {titulo:'Cresce para 10 milhões',cfg:{nvet:3,indice:false},texto:'A mesma busca exata, agora com 10 milhões de vetores: cada pergunta compara com todos. A latência vai para segundos.',olhe:'o contador de latência e o nó HNSW vermelho (“exata”).',foco:['hnsw','pg']},
 {titulo:'HNSW: poucos saltos no grafo',cfg:{nvet:3,indice:true,ef:64,m:16},texto:'Com o índice, a busca anda pelo grafo e compara alguns milhares de vetores em vez de 10 milhões. Paga com memória e com um recall um pouco menor que 100%.',olhe:'latência em dezenas de ms e o recall estimado no nó HNSW.',foco:['hnsw']},
 {titulo:'Trocar o modelo sem reindexar',cfg:{mesmoModelo:false,filtro:false},texto:'Alguém atualizou o modelo da pergunta e esqueceu de reindexar. Nenhum erro aparece: os resultados só ficam sem sentido. O filtro por modelo em cada vetor transforma o lixo silencioso em top-k vazio, que dá para ver e corrigir.',olhe:'o contador “Modelos misturados” e o Embedder vermelho.',foco:['emb','filtro']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Componentes',`<ul>${[['Modelo de embedding','Rede que lê o texto e devolve um vetor. No projeto: bge-m3 (multilíngue, 1.024 dimensões) no Ollama.'],['Vetor','Lista de números. Cada dimensão captura algum aspecto do significado, não interpretável isoladamente.'],['Similaridade de cosseno','Mede o ângulo entre dois vetores: 1 = mesma direção, 0 = sem relação.'],['Banco vetorial','PostgreSQL + extensão pgvector, tabela <code>vector_store</code> com coluna <code>vector(1024)</code>.'],['Índice ANN (HNSW)','Grafo que permite achar vizinhos aproximados sem comparar com todos os vetores.'],['Metadados','Documento, artigo, vigência e modelo de embedding junto de cada vetor, com índice GIN, para filtrar.'],['Versão do modelo','Vetores de modelos diferentes não são comparáveis. Cada vetor guarda <code>modelo_embedding</code>.']].map(x=>`<li><b>${x[0]}.</b> ${x[1]}</li>`).join('')}</ul>`],
  ['No projeto (Assistente Consignado)','<p>bge-m3 → pgvector com HNSW por cosseno; 168 chunks vigentes na estratégia por estrutura.</p><ul><li>Embedding <b>bge-m3</b> no Ollama, 1.024 dimensões, escolhido no smoke test da Onda 0.</li><li><code>PgVectorStore</code> do Spring AI com wiring manual (sem starter) e <code>initializeSchema=false</code>: schema só pelo Flyway.</li><li><code>V1__vector_store.sql</code>: tabela <code>vector_store</code>, coluna <code>vector(1024)</code>, índice HNSW com cosseno e índice GIN nos metadados.</li><li>Metadados: documento_id, título, referência, dispositivo, vigência, vigente, url_oficial, <b>modelo_embedding</b>, estratégia, ordem.</li><li>Porta <code>BuscaDeTrechos</code> no domínio; tipos do Spring AI só em <code>PgVectorBuscaDeTrechos</code>.</li></ul><p class="muted">Arquivos: V1__vector_store.sql, PgVectorBuscaDeTrechos.java, BuscaDeTrechos.java, compose.yaml, config/rag.yml.</p><p class="muted">Lição: os testes usam embedding simulado (WireMock) e Testcontainers com pgvector real; o recall verdadeiro só se confirma com o bge-m3 real, em avaliação opt-in fora do CI.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto: seis cenas.</li><li>Passos: do texto ao vizinho; HNSW por dentro.</li><li>Lab: experimento de significado e o grafo navegável.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Embedding × LLM de chat','O modelo de embedding não gera texto: só devolve o vetor. São modelos e papéis diferentes.'],
  ['Similaridade × relevância','Alta similaridade significa “fala do mesmo assunto”, não “responde a pergunta”. Por isso existem reranking e o filtro do modelo (contextoSuficiente).'],
  ['HNSW × busca exata','HNSW pode perder o vizinho mais próximo de verdade. Ajuste ef_search se o recall cair.'],
  ['Cosseno × produto interno','Iguais só com vetores normalizados.'],
  ['Score × probabilidade','0,6 não significa “60% certo”. Calibre por modelo.']]}],

passosCfg:{},
passos:[
 {titulo:'Do texto ao vizinho mais próximo',intro:'Indexação e consulta, como no projeto.',passos:fl([
  ['Indexação: o trecho vira vetor','Cada chunk (com cabeçalho “referência — dispositivo”) é enviado ao modelo de embedding.','POST /api/embed   (Ollama, bge-m3)\n"IN PRES/INSS 138/2022 — art. 5º, V\\n... margem consignável de 35% ..."'],
  ['Normaliza (quando o modelo não normaliza)','Divide pela norma para que produto interno = cosseno.','float n = (float) Math.sqrt(dot(v, v));\n→ for (int i = 0; i < v.length; i++) v[i] /= n;'],
  ['Grava com metadados','Vetor de 1.024 floats + metadados, com id determinístico (upsert).','{ id: uuid(doc|estrategia|modelo|ordem), embedding: [0.012, -0.044, ...],\n  metadata: { documento_id, dispositivo:"art. 5º, V", vigente:true,\n              modelo_embedding:"bge-m3", estrategia:"estrutura" } }'],
  ['Consulta: a pergunta vira vetor','Mesmo modelo, mesmo espaço. Modelo diferente geraria um vetor incomparável.','float[] q = embeddingModel.embed("Qual o limite de desconto do aposentado?");'],
  ['Busca no índice com filtro','O pgvector percorre o grafo HNSW e aplica o filtro de metadados.',"SELECT ... FROM vector_store\nWHERE metadata->>'vigente'='true' AND metadata->>'modelo_embedding'='bge-m3'\n→ ORDER BY embedding <=> :pergunta LIMIT 5;   -- ilustrativo"],
  ['Devolve os vizinhos','Top-k com score (1 − distância). No projeto, trechos abaixo de 0,45 nem vão ao modelo (lab RAG).',null]],
  [{foco:['trecho','emb'],caminho:['trecho','emb']},{foco:['norm'],caminho:['emb','norm']},{foco:['pg'],caminho:['norm','pg']},{foco:['perg','emb'],caminho:['perg','emb','norm']},{foco:['hnsw','filtro'],caminho:['norm','hnsw']},{foco:['topk'],caminho:['hnsw','fusao','topk']}])},
 {titulo:'HNSW e busca híbrida por dentro',passos:fl([
  ['Camadas','Cada vetor entra numa camada sorteada (poucos no topo, todos na base). O topo tem saltos longos.','-- pgvector\nCREATE INDEX ON vector_store USING hnsw (embedding vector_cosine_ops)\n→   WITH (m = 16, ef_construction = 64);'],
  ['Descida gulosa','Na camada de cima, anda para o vizinho mais perto da consulta até não melhorar; desce e repete.',null],
  ['ef_search','Na base, mantém os ef melhores candidatos em vez de só um. Mais ef: mais recall, mais comparações.','SET hnsw.ef_search = 100;   -- por sessão/transação'],
  ['Recall × latência','Meça recall@k contra busca exata numa amostra e escolha o menor ef que atinge a meta.','~ recall@10 = |ANN ∩ exata| / 10'],
  ['BM25 em paralelo','Full-text do Postgres acha o literal.',"SELECT id FROM vector_store\nWHERE to_tsvector('portuguese', content) @@ plainto_tsquery('portuguese', 'art 6')"],
  ['Fusão RRF','Soma 1/(60 + posição) de cada lista e reordena.','score(d) = Σ_listas 1 / (60 + rank_lista(d))']],
  [{foco:['hnsw'],cfg:{nvet:3}},{foco:['hnsw'],cfg:{nvet:3}},{foco:['hnsw'],cfg:{nvet:3,ef:120}},{foco:['hnsw','topk'],cfg:{nvet:3,ef:8,m:8}},{foco:['bm25'],caminho:['perg','bm25'],cfg:{bm25:true,exatos:60}},{foco:['fusao'],caminho:['bm25','fusao','topk'],cfg:{bm25:true,exatos:60}}])}],

cenarios:[
 Q('70% das perguntas citam artigo ou espécie, e só a busca vetorial está ligada. O acerto nesses casos:',['Fica perto de 100%','Cai: números parecidos ficam no mesmo lugar do espaço','Sobe','Não muda'],1,
  'O vetor resume significado; “art. 6º” e “art. 9º” ficam quase iguais. BM25 resolve o literal.',
  {titulo:'Números, só vetor',situacao:'70% de perguntas com número/código, só busca vetorial.',skill:'hibrida',setup:{exatos:70,bm25:false,carga:12},rotulo:'só vetor',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`Números/códigos: ${P.c.n_ex?Math.round((P.c.ok_ex||0)/P.c.n_ex*100):0}% de acerto; geral ${pct(P)}%.`,
   erros:['Achar que embedding resolve qualquer busca.','Tentar resolver com chunk menor.']}),
 Q('Você desliga o filtro de metadados. O que aparece?',['Nada','Respostas citando redação revogada','Busca mais lenta','Top-k vazio'],1,
  'Sem vigente = true, as redações revogadas competem com as vigentes e às vezes ganham.',
  {titulo:'Sem filtro de vigência',situacao:'Filtro de metadados desligado.',skill:'dimensoes',setup:{filtro:false,carga:12},rotulo:'sem filtro',
   ate:P=>(P.c.revog||0)>=2,tempo:14,resultado:P=>`${P.c.revog||0} citação(ões) de redação revogada em ${P.c.resp||0} buscas.`,
   erros:['Apagar normas revogadas (perde histórico) em vez de filtrar.']}),
 Q('A pergunta passa a usar um modelo novo; o índice continua no antigo e não há filtro por modelo. O que acontece?',['Erro de SQL','Resultados sem sentido, sem erro nenhum','Fica igual','Top-k vazio'],1,
  'Espaços diferentes: a distância não significa nada. O pior é ser silencioso.',
  {titulo:'Modelos misturados',situacao:'Pergunta no modelo novo, índice no antigo, sem filtro.',skill:'dimensoes',setup:{mesmoModelo:false,filtro:false,carga:12},rotulo:'modelos misturados',
   ate:P=>(P.c.lixo||0)>=3,tempo:14,resultado:P=>`${P.c.lixo||0} resultados sem sentido; acerto ${pct(P)}%.`,
   erros:['Trocar modelo “só na consulta” para testar em produção.']}),
 Q('10 milhões de vetores e busca exata. A latência por pergunta fica em:',['~10 ms','Alguns segundos','~100 ms','Igual a 168 vetores'],1,
  'Busca exata compara com todos: cresce linearmente com o corpus.',
  {titulo:'Exata em 10 milhões',situacao:'10 milhões de vetores de 1.024 dims, sem índice.',skill:'hnsw',setup:{nvet:3,indice:false},rotulo:'busca exata',
   ate:P=>(P.c.resp||0)>=2,tempo:8,resultado:P=>`Latência ${P.s.lastLat} ms por busca.`,
   erros:['Testar com 168 vetores e concluir que “é rápido”.']}),
 Q('HNSW com m=4 e ef_search=4 em 10 milhões. O que acontece?',['Recall perfeito e rápido','Muito rápido, mas o recall cai: parte das buscas perde o trecho certo','Lento','Erro de índice'],1,
  'Pouca ligação e poucos candidatos: a busca gulosa para num vizinho bom, não no certo.',
  {titulo:'HNSW mal ajustado',situacao:'10 milhões, m=4, ef=4.',skill:'hnsw',setup:{nvet:3,m:4,ef:4,carga:12},rotulo:'HNSW econômico',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`Acerto ${pct(P)}% com latência ${P.s.lastLat} ms (recall estimado ${Math.round(recall(P.cfg)*100)}%).`,
   erros:['Não medir recall contra a busca exata.']}),
 Q('Produto interno com vetores que não foram normalizados. O que acontece?',['Igual ao cosseno','Trechos longos (vetores “maiores”) ganham mesmo sem ser os mais parecidos','Fica mais preciso','Erro'],1,
  'Produto interno = |A|·|B|·cos θ. Sem normalizar, o tamanho entra na conta.',
  {titulo:'Sem normalizar',situacao:'Métrica produto interno, vetores sem normalização.',skill:'normalizacao',setup:{metrica:false,normaliza:false,carga:12},rotulo:'produto interno cru',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`Acerto ${pct(P)}%.`,
   erros:['Trocar para produto interno “porque é mais rápido” sem normalizar.']}),
 Q('Só BM25 ligado e perguntas por sinônimo (“limite de desconto”). O acerto:',['Alto','Baixo: a norma diz “margem consignável”','Igual ao vetor','Zero sempre'],1,
  'Lexical depende de palavras em comum.',
  {titulo:'Só lexical',situacao:'Busca vetorial desligada, só BM25, perguntas por significado.',skill:'similaridade',setup:{vetor:false,bm25:true,exatos:0,carga:12},rotulo:'só BM25',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`Acerto ${pct(P)}%.`,
   erros:['Achar que basta adicionar sinônimos à mão.']})],

skills:[
 {id:'similaridade',nome:'Similaridade por significado',curto:'Similaridade',
  main:Q('Só BM25, perguntas por sinônimo. Acerto?',['Alto','Baixo','Igual'],1,'Sem palavras em comum, o lexical não acha.',
   {setup:{vetor:false,bm25:true,exatos:0,carga:12},rotulo:'só BM25',ate:P=>(P.c.resp||0)>=10,tempo:12,resultado:P=>`Acerto ${pct(P)}%.`}),
  nar:Q('Dois textos sem nenhuma palavra em comum podem ter similaridade alta?',['Não','Sim, se falam da mesma coisa','Só em inglês'],1,'Embeddings capturam significado.'),
  devil:Q('Similaridade 0,67 quer dizer que o trecho responde a pergunta. Certo?',['Certo','Não: diz “fala do mesmo assunto”; relevância exige reranking ou checagem do modelo','Certo, acima de 0,5'],1,'No projeto, top-1 errado teve mediana 0,61: perto demais.'),
  explica:'O modelo de embedding põe textos parecidos perto. <b>Cosseno</b> mede o ângulo (1 = mesma direção). Scores absolutos variam por modelo e separam mal certo de errado (0,67 × 0,61 no projeto): use para ordenar, não para decidir sozinho.',
  reteste:Q('O que o operador &lt;=&gt; do pgvector devolve?',['Similaridade','Distância de cosseno (1 − similaridade)','Produto interno'],1,'Ordene ascendente.'),
  tarefa:{texto:'Com <b>perguntas por significado</b> (0% números), faça o acerto ficar <b>≥ 85%</b> em 12 buscas.',setup:{vetor:false,bm25:true,exatos:0,carga:12},restricao:c=>c.exatos<=10,
   check:P=>okPct(P,12),dica:'Ligue a busca vetorial e reinicie o palco.',ok:'Significado, não palavra.'}},
 {id:'dimensoes',nome:'Dimensões, metadados e versão do modelo',curto:'Modelo',
  main:Q('Pergunta no modelo novo, índice no antigo, sem filtro. O que aparece?',['Erro','Resultados sem sentido, silenciosos','Nada muda'],1,'Espaços diferentes.',
   {setup:{mesmoModelo:false,filtro:false,carga:12},rotulo:'modelos misturados',ate:P=>(P.c.lixo||0)>=2,tempo:12,resultado:P=>`${P.c.lixo||0} resultados sem sentido.`}),
  nar:Q('Quanto ocupam 1 milhão de vetores de 1.024 dims em float32?',['~40 MB','~4 GB','~400 GB'],1,'1e6 × 1.024 × 4 bytes ≈ 4,1 GB.'),
  devil:Q('Modelo com 3.072 dimensões é sempre melhor. Concorda?',['Sim','Não: custa 3× memória e tempo; o ganho precisa ser medido no seu domínio','Sim, se for multilíngue'],1,'Meça hit@k antes de trocar.'),
  explica:'Mais <b>dimensões</b> = mais memória (dims × 4 bytes) e tempo; ganho só medindo. Cada vetor guarda <b>modelo_embedding</b> e <b>vigente</b>; toda busca filtra por eles. Trocar modelo = reindexar numa coleção paralela, comparar e só então virar.',
  reteste:Q('Por que gravar o modelo em cada vetor?',['Estética','Para filtrar e poder reindexar com outro modelo sem misturar','Exigência do SQL'],1,'Coleção paralela sem janela vazia.'),
  tarefa:{texto:'Com <b>1 milhão de vetores</b>, deixe a memória <b>≤ 5 GB</b>, <b>zero</b> revogadas e modelos misturados, e acerto <b>≥ 85%</b> em 12 buscas.',setup:{nvet:2,dims:3,mesmoModelo:false,filtro:false,carga:12},restricao:c=>c.nvet===2,
   check:P=>okPct(P,12)&&mem(P.cfg)<=5&&!(P.c.revog)&&!(P.c.lixo),dica:'Reindexe (mesmo modelo), ligue o filtro e baixe as dimensões para 1.024 ou menos. Reinicie.',ok:'Índice coerente, filtrado e do tamanho certo.'}},
 {id:'hnsw',nome:'Índices ANN (HNSW)',curto:'HNSW',
  main:Q('10 milhões, busca exata. Latência?',['Milissegundos','Segundos','Microssegundos'],1,'Compara com todos.',
   {setup:{nvet:3,indice:false},rotulo:'exata',ate:P=>(P.c.resp||0)>=2,tempo:8,resultado:P=>`${P.s.lastLat} ms.`}),
  nar:Q('O que ef_search controla?',['Ligações por nó','Quantos candidatos manter na busca','Dimensões'],1,'Mais candidatos, mais recall e tempo.'),
  devil:Q('Com 168 vetores, HNSW é essencial. Concorda?',['Sim','Não: busca exata é instantânea; o índice é preparo para crescer','Sim, o pgvector exige'],1,'ANN vale a partir de dezenas de milhares.'),
  explica:'<b>HNSW</b> é um grafo em camadas: saltos longos no topo, ajuste fino na base. <b>m</b> = ligações por nó (recall e memória); <b>ef_search</b> = candidatos mantidos (recall e latência). Ajuste medindo recall@k contra a busca exata.',
  reteste:Q('O recall caiu depois que o corpus cresceu. Primeiro ajuste barato?',['Trocar o modelo','Aumentar ef_search','Desligar o índice'],1,'Ajuste por sessão, sem reconstruir.'),
  tarefa:{texto:'Com <b>10 milhões de vetores</b>, deixe a latência <b>≤ 50 ms</b> com acerto <b>≥ 85%</b> em 12 buscas.',setup:{nvet:3,indice:false,exatos:0,carga:12},restricao:c=>c.nvet===3,
   check:P=>okPct(P,12)&&P.s.lastLat<=50,dica:'Ligue o HNSW e ajuste ef_search e m (ef muito baixo derruba o recall). Reinicie.',ok:'Poucos milhares de comparações, recall alto.'}},
 {id:'hibrida',nome:'Busca híbrida',curto:'Híbrida',
  main:Q('70% de perguntas com número e só vetor. O que cai?',['Nada','O acerto nos números','A latência'],1,'Números ficam juntos no espaço.',
   {setup:{exatos:70,carga:12},rotulo:'só vetor',ate:P=>(P.c.n_ex||0)>=6,tempo:12,resultado:P=>`Números: ${P.c.n_ex?Math.round((P.c.ok_ex||0)/P.c.n_ex*100):0}%.`}),
  nar:Q('Para “108 parcelas” × “cento e oito”, quem ajuda mais?',['Só o vetor','A busca lexical, combinada ao vetor','Normalização'],1,'Literal pede lexical.'),
  devil:Q('Híbrida é sempre melhor; ligue sempre. Concorda?',['Sim','Quase sempre ajuda, mas custa uma consulta a mais e um passo de fusão; meça no seu corpus','Nunca ajuda'],1,'Ganho medido, não presumido.'),
  explica:'<b>BM25</b> acerta o literal (artigos, siglas, códigos); o <b>vetor</b> acerta o sinônimo. <b>RRF</b> funde as listas: Σ 1/(60 + posição). No Postgres, tsvector + pgvector na mesma base.',
  reteste:Q('O que o RRF usa para fundir?',['Os scores brutos','As posições em cada lista','O tamanho do texto'],1,'Posições: não precisa calibrar escalas diferentes.'),
  tarefa:{texto:'Com <b>70% de perguntas com número/código</b> e a <b>busca vetorial ligada</b>, faça o acerto ficar <b>≥ 85%</b> em 12 buscas.',setup:{exatos:70,bm25:false,carga:12},restricao:c=>c.vetor&&c.exatos>=70,
   check:P=>okPct(P,12),dica:'Ligue o BM25 (fusão) e reinicie o palco.',ok:'Literal e significado, juntos.'}},
 {id:'normalizacao',nome:'Normalização e métrica',curto:'Normalização',
  main:Q('Produto interno sem normalizar. Quem ganha?',['O mais parecido','Os trechos com vetor “maior” (longos)','Ninguém'],1,'Tamanho entra na conta.',
   {setup:{metrica:false,normaliza:false,carga:12},rotulo:'sem normalizar',ate:P=>(P.c.resp||0)>=10,tempo:12,resultado:P=>`Acerto ${pct(P)}%.`}),
  nar:Q('Normalizar um vetor significa…',['Arredondar','Dividir pela norma, deixando comprimento 1','Remover dimensões'],1,'v / ‖v‖.'),
  devil:Q('Se normalizei, tanto faz cosseno ou produto interno. Concorda?',['Sim: com norma 1 eles ordenam igual, e o produto interno é mais barato','Não, cosseno é sempre melhor','Não, produto interno erra'],0,'Com vetores unitários, A·B = cos θ.'),
  explica:'cos θ = A·B / (‖A‖‖B‖). Com vetores <b>normalizados</b> (‖v‖ = 1), produto interno = cosseno e é mais barato. Sem normalizar, produto interno favorece vetores grandes. Confira se o modelo já normaliza.',
  reteste:Q('[3, 4] normalizado é…',['[0,3; 0,4]','[0,6; 0,8]','[1, 1]'],1,'Norma 5.'),
  tarefa:{texto:'Mantendo <b>produto interno</b> (mais barato), faça o acerto ficar <b>≥ 85%</b> em 12 buscas.',setup:{metrica:false,normaliza:false,exatos:0,carga:12},restricao:c=>!c.metrica,
   check:P=>okPct(P,12),dica:'Normalize os vetores e reinicie o palco.',ok:'Vetores unitários: produto interno = cosseno.'}}],

diagnostico:[
 Q('“Limite de desconto” × “margem consignável” sem palavras em comum: a similaridade de embedding tende a ser…',['Zero','Relativamente alta','Negativa','Não sei'],1,'',{skill:'similaridade'}),
 Q('Trocar o modelo de embedding exige…',['Nada','Recalcular todos os vetores','Só trocar a métrica','Não sei'],1,'',{skill:'dimensoes'}),
 Q('Aumentar ef_search no HNSW…',['Diminui o recall','Aumenta recall e latência','Muda as dimensões','Não sei'],1,'',{skill:'hnsw'}),
 Q('Perguntas com “art. 6º” e códigos se beneficiam de…',['Só vetor','Busca lexical combinada (híbrida)','Normalização','Não sei'],1,'',{skill:'hibrida'}),
 Q('Com vetores normalizados, produto interno e cosseno…',['Ordenam igual','São opostos','Não se comparam','Não sei'],0,'',{skill:'normalizacao'})],

final:{pergunta:Q('Palco: modelos misturados, sem filtro, 10 milhões em busca exata, produto interno cru, só vetor com muitos números. O que você corrige <b>primeiro</b>?',['A latência','A coerência dos dados: mesmo modelo e filtro de vigência; depois índice, métrica e híbrida','A métrica','Adicionar BM25'],1,'Resultado sem sentido ou revogado é pior que lento. Depois performance e qualidade fina.',
  {setup:{mesmoModelo:false,filtro:false,nvet:3,indice:false,metrica:false,normaliza:false,exatos:50},rotulo:'busca em pane',tempo:5}),
 tarefa:{texto:'Recupere: acerto <b>≥ 85%</b> em 12 buscas, latência <b>≤ 50 ms</b>, <b>zero</b> revogadas e modelos misturados, com <b>10 milhões</b> de vetores e 50% de perguntas com número.',
  setup:{mesmoModelo:false,filtro:false,nvet:3,indice:false,metrica:false,normaliza:false,exatos:50,carga:12},restricao:c=>c.nvet===3&&c.exatos>=50,
  check:P=>okPct(P,12)&&P.s.lastLat<=50&&!(P.c.revog)&&!(P.c.lixo),dica:'Mesmo modelo, filtro, HNSW com ef ≥ 64, normalizar, BM25. Reinicie.',ok:'Coerente, rápido e híbrido.'}},

casos:[
 {tipo:'grupo',titulo:'Cases',blocos:[{tipo:'acordeao',intro:'Case 2 é do projeto pessoal (real); 1 e 3 são hipotéticos.',itens:[
  ['Case 1 · Busca de FAQ por significado (hipotético)','<p><b>Contexto.</b> Site com 300 perguntas frequentes. <b>Problema.</b> Busca por palavra não acha “cancelar assinatura” quando o usuário escreve “parar de pagar”. <b>Objetivo.</b> FAQ certa no top-3.</p><ol><li>Gerar embeddings das perguntas da FAQ.</li><li>Busca exata (300 vetores não precisam de índice).</li><li>Mostrar o top-3.</li></ol><p><b>Resultado.</b> Acerto alto sem infraestrutura nova. <b>Aprendizado.</b> Nem todo caso precisa de índice ANN.</p>'],
  ['Case 2 · Normas do INSS no pgvector (projeto real)','<p><b>Contexto.</b> 168 chunks vigentes, normas com vigência e redações revogadas. <b>Problema.</b> Não misturar norma revogada nem vetores de modelos diferentes. <b>Objetivo.</b> Retrieval confiável e reindexável.</p><ol><li>Metadados com vigência e modelo.</li><li>Filtro fixo em toda busca.</li><li>Ids determinísticos para upsert.</li><li>Reindexação com outro modelo sem apagar o atual.</li></ol><p><b>Resultado.</b> hit@3 de documento = 1,00 com a estratégia por estrutura. <b>Aprendizado.</b> Metadados valem tanto quanto o vetor.</p>'],
  ['Case 3 · 10 milhões de documentos jurídicos (hipotético)','<p><b>Contexto.</b> Escritório quer busca semântica em toda a jurisprudência. <b>Problema.</b> Busca exata lenta; índice ocupa muita memória; filtros por tribunal e data. <b>Restrições.</b> Latência &lt; 200 ms, custo de memória.</p><ol><li>HNSW com m e ef_search ajustados por benchmark de recall.</li><li>Particionar por tribunal.</li><li>Busca híbrida (BM25 + vetor) para números de processo.</li><li>Reranking do top-50.</li><li>Reindexação planejada a cada troca de modelo.</li></ol><p><b>Alternativas.</b> Banco vetorial gerenciado, quantização (halfvec, binário). <b>Resultado esperado.</b> Recall@10 acima da meta com latência controlada. <b>Aprendizado.</b> Em escala, o trabalho vira tuning de recall × memória × latência.</p>']]}]},
 {tipo:'grupo',titulo:'Decisões e números do projeto',blocos:[
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Em vez de','Por quê'],rows:[['pgvector no Postgres','banco vetorial dedicado','Um banco a menos para operar; SQL, transações e Flyway que já conhece.'],['Schema pelo Flyway','initializeSchema=true do Spring AI','Controle de DDL e migrations versionadas, regra do AGENTS.md.'],['Modelo gravado em cada vetor','coleção única sem versão','Permite reindexar com outro modelo sem janela vazia nem mistura.'],['HNSW','IVFFlat','Não exige treino prévio sobre os dados e tem bom recall padrão.']]},
  {tipo:'tabela',titulo:'Scores de cosseno medidos (bge-m3)',head:['Situação','Mediana','Faixa'],rows:[['Top-1 com documento certo','0,67','0,56 a 0,80'],['Top-1 com documento errado','0,61','—'],['Pergunta sem fonte no corpus','0,53','0,41 a 0,67']],nota:'Separação fraca: por isso o score só limita a confiança, nunca a eleva (lab RAG).'}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['Misturar modelos de embedding','Vetores incomparáveis, resultados aleatórios sem erro visível.','alto'],['Embedding de texto enorme','Vetor diluído: o Anexo II inteiro num chunk perdeu para trechos menores.','médio'],['Esquecer o filtro de vigência','O RAG cita norma revogada.','alto'],['Confiar no score absoluto','0,6 não significa “60% certo”. Calibre por modelo.','médio'],['Números literais','“108 parcelas” × “cento e oito”: embedding não resolve bem; busca híbrida ajuda.','médio'],['Produto interno sem normalizar','Trechos longos dominam.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['HNSW com m alto','Mais recall','Mais memória e indexação lenta'],['Dimensão maior','Mais nuance','Mais armazenamento e busca mais cara'],['pgvector','Um banco só','Menos recursos que bancos dedicados em escala muito grande'],['Híbrida','Literal + significado','Consulta extra e fusão']]},
  {tipo:'tabela',titulo:'Busca lexical × semântica × híbrida',head:['','Lexical (BM25)','Semântica (vetor)','Híbrida'],rows:[['Sinônimos','Não','Sim','Sim'],['Números e códigos exatos','Ótima','Fraca','Ótima'],['Precisa de modelo','Não','Sim','Sim'],['No projeto','Não','Sim','Planejada']]},
  {tipo:'tabela',titulo:'Índices do pgvector',head:['','HNSW','IVFFlat'],rows:[['Treino prévio','Não','Sim (listas a partir dos dados)'],['Recall padrão','Alto','Depende de probes'],['Memória','Maior','Menor'],['Construção','Mais lenta','Mais rápida']]}]},
 {tipo:'grupo',titulo:'Quiz, prática e modos',blocos:[
  {tipo:'revelar',titulo:'Quiz do lab anterior',itens:QUIZ.map(r=>({q:r[0],partes:[['Resposta.',r[1][r[2]]],['Por quê.',r[3],'mid']]}))},
  {tipo:'revelar',titulo:'Decisão',itens:[{q:'Como você mediria se vale a pena trocar o bge-m3 por outro modelo?',partes:[['Uma resposta possível.','Reindexar numa coleção paralela (o projeto permite, pelo metadado do modelo), rodar a avaliação de retrieval (hit@k, MRR por documento e artigo) nas mesmas perguntas e comparar. Considerar latência e memória. Trocar só com ganho medido e novo ADR.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: mostre como o HNSW insere um vetor novo, camada por camada.','Falhas: misture vetores de dois modelos no mesmo índice e mostre o que acontece com o top-5.','Arquiteto: projete a busca para 50 milhões de trechos com filtro por cliente e latência de 100 ms.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Vetores · produto escalar e cosseno · normalização'],['Dependentes','Embeddings · busca k-NN · metadados · dimensões'],['Avançados','HNSW e ANN · busca híbrida · reranking · versionamento de índice · quantização'],['Labs relacionados','LLM por dentro · RAG · Evals']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Embedding','Vetor que representa o significado de um texto.'],['Cosseno','Similaridade pelo ângulo entre vetores.'],['ANN','Busca de vizinhos aproximados.'],['HNSW','Índice em grafo hierárquico para ANN.'],['Recall@k','Fração dos relevantes que aparece nos k primeiros.'],['pgvector','Extensão do PostgreSQL para vetores.'],['BM25','Ranking lexical por frequência de termos.'],['RRF','Reciprocal Rank Fusion: fusão de rankings por posição.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://github.com/pgvector/pgvector">pgvector — README</a>','<a href="https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html">Spring AI — PGvector</a>','<a href="https://huggingface.co/BAAI/bge-m3">BGE-M3 — model card</a>','<a href="https://arxiv.org/abs/1603.09320">Malkov e Yashunin — artigo do HNSW</a>','Cormack et al., “Reciprocal Rank Fusion” (SIGIR 2009)']}]
};

/* ---------- Lab livre: os dois experimentos do lab anterior ---------- */
window.TEMA.labExtra=function(box,{el,H}){
 const dims=['margem','juros','prazo','benefício','culinária','investimento'];
 const lex={margem:[1,0,0,0,0,0],consignavel:[.6,0,0,.3,0,0],limite:[.7,.2,.2,0,0,0],desconto:[.7,0,0,.2,0,0],comprometer:[.6,0,0,.2,0,0],percentual:[.5,.3,0,0,0,0],juros:[0,1,0,0,0,.2],taxa:[0,.9,0,0,0,.2],teto:[.2,.6,.2,0,0,0],selic:[0,.6,0,0,0,.6],parcelas:[0,0,.9,0,0,0],prazo:[0,0,1,0,0,0],meses:[0,0,.7,0,0,0],quantas:[0,0,.3,0,0,0],aposentado:[0,0,0,1,0,0],beneficio:[.2,0,0,1,0,0],inss:[.2,0,0,.7,0,0],bpc:[.2,0,0,.8,0,0],bolo:[0,0,0,0,1,0],receita:[0,0,0,0,.8,0],cenoura:[0,0,0,0,1,0],forno:[0,0,0,0,.9,0],investir:[0,.2,0,0,0,1],tesouro:[0,.2,0,0,0,.9],rendimento:[0,.3,0,0,0,.8]};
 const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase(),words=s=>norm(s).match(/[a-z]+/g)||[];
 const emb=s=>{const v=[0,0,0,0,0,0];words(s).forEach(w=>{const k=lex[w]||lex[w.replace(/s$/,'')];if(k)k.forEach((x,i)=>v[i]+=x)});return v};
 const cos=(a,b)=>{const d=a.reduce((s,x,i)=>s+x*b[i],0),na=Math.hypot(...a),nb=Math.hypot(...b);return na&&nb?d/(na*nb):0};
 const docs=['A margem consignável é de 35% do benefício.','O prazo máximo é de 108 parcelas mensais.','A taxa de juros não pode passar do teto de 1,85% ao mês.','O aposentado do INSS pode autorizar o desconto no benefício.','O BPC tem limite próprio de comprometimento.','Receita de bolo de cenoura com cobertura.','Investir no Tesouro Selic tem rendimento diário.'];
 const q=el('input',{type:'text','aria-label':'Pergunta',style:'width:100%;min-height:44px;background:var(--s2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font:16px inherit'});q.value='Qual o limite de desconto do aposentado?';
 const out=el('div',{class:'stack'});
 const rank=()=>{const qv=emb(q.value),qw=new Set(words(q.value).filter(w=>w.length>3));
  const r=docs.map(d=>[d,cos(qv,emb(d)),words(d).filter(w=>qw.has(w)).length]).sort((a,b)=>b[1]-a[1]);
  out.replaceChildren(H('p','muted','Vetor da pergunta: ['+qv.map(x=>x.toFixed(1)).join(' · ')+'] ('+dims.join(', ')+')'),
   ...r.map(([d,s,o],i)=>el('div',null,el('div',{style:'display:flex;justify-content:space-between;gap:8px;font-size:14px'},el('span',null,(i<3?'★ ':'')+d),el('b',null,s.toFixed(2))),
    el('div',{style:'height:8px;border-radius:6px;background:var(--s2)'},el('div',{style:`height:100%;width:${Math.max(0,s)*100}%;border-radius:6px;background:var(--blue)`})),H('p','muted',o+' palavra(s) em comum'))))};
 q.addEventListener('input',rank);
 const ex=[['Qual o limite de desconto do aposentado?','sinônimo'],['Quantas parcelas posso fazer?','prazo'],['Qual o teto da taxa?','juros'],['Quero investir meu dinheiro','fora'],['receita','ambígua']];
 box.append(H('h3',null,'1 · Similaridade por significado'),H('p','muted','Simulação: espaço de 6 dimensões com vocabulário escrito à mão. O bge-m3 real tem 1.024 dimensões aprendidas, não interpretáveis.'),q,
  el('div',{class:'row'},ex.map(([v,l])=>el('button',{class:'seg',on:{click:()=>{q.value=v;rank()}}},l))),out);rank();
 /* grafo NSW */
 let seed=5;const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 const N=160,pts=[...Array(N)].map(()=>[rnd(),rnd()]);let M=4,EF=1,G=[],query=[.82,.25],path=[],visited=new Set(),best=-1,truth=-1;
 const d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
 const build=()=>{G=pts.map((p,i)=>pts.map((q2,j)=>[j,d2(p,q2)]).filter(x=>x[0]!==i).sort((a,b)=>a[1]-b[1]).slice(0,M).map(x=>x[0]));for(let i=0;i<N;i+=8){const j=Math.floor(rnd()*N);if(j!==i){G[i].push(j);G[j].push(i)}}};
 const search=()=>{const D=i=>d2(pts[i],query);visited=new Set([0]);const parent={0:-1};let C=[0],W=[0];
  while(C.length){C.sort((a,b)=>D(a)-D(b));const c=C.shift();W.sort((a,b)=>D(a)-D(b));if(D(c)>D(W[W.length-1]))break;
   for(const n of G[c]){if(visited.has(n))continue;visited.add(n);if(W.length<EF||D(n)<D(W[W.length-1])){parent[n]=c;C.push(n);W.push(n);W.sort((a,b)=>D(a)-D(b));if(W.length>EF)W.pop()}}}
  best=W[0];path=[];for(let i=best;i!==-1&&i!==undefined;i=parent[i])path.unshift(i);truth=pts.map((p,i)=>[i,d2(p,query)]).sort((a,b)=>a[1]-b[1])[0][0]};
 const cv=el('canvas',{style:'width:100%;height:260px;border-radius:10px;background:var(--s2);touch-action:manipulation','aria-label':'Grafo navegável: toque para mudar a pergunta'});
 const info=H('p',null,'');
 const draw=()=>{const r=cv.getBoundingClientRect(),dpr=devicePixelRatio||1,w=r.width||320,h=r.height||260;cv.width=w*dpr;cv.height=h*dpr;const x=cv.getContext('2d');x.scale(dpr,dpr);
  const cs=getComputedStyle(document.documentElement),col=k=>cs.getPropertyValue(k).trim()||'#888';const X=p=>12+p[0]*(w-24),Y=p=>12+p[1]*(h-24);
  x.strokeStyle=col('--line');x.lineWidth=1;G.forEach((ns,i)=>ns.forEach(j=>{if(j>i){x.beginPath();x.moveTo(X(pts[i]),Y(pts[i]));x.lineTo(X(pts[j]),Y(pts[j]));x.stroke()}}));
  pts.forEach((p,i)=>{x.globalAlpha=visited.has(i)?1:.4;x.fillStyle=visited.has(i)?col('--blue'):col('--mute');x.beginPath();x.arc(X(p),Y(p),visited.has(i)?3.5:2.5,0,7);x.fill()});x.globalAlpha=1;
  x.strokeStyle=col('--blue');x.lineWidth=2.5;x.beginPath();path.forEach((i,k)=>k?x.lineTo(X(pts[i]),Y(pts[i])):x.moveTo(X(pts[i]),Y(pts[i])));x.stroke();
  const mark=(i,c,rr)=>{x.strokeStyle=c;x.lineWidth=2;x.beginPath();x.arc(X(pts[i]),Y(pts[i]),rr,0,7);x.stroke()};mark(0,col('--ink'),7);if(truth>=0)mark(truth,col('--mid'),10);if(best>=0)mark(best,col('--blue'),7);
  x.strokeStyle=col('--red');x.lineWidth=2.5;x.beginPath();x.moveTo(X(query)-6,Y(query));x.lineTo(X(query)+6,Y(query));x.moveTo(X(query),Y(query)-6);x.lineTo(X(query),Y(query)+6);x.stroke()};
 const go=()=>{search();draw();const ok=best===truth;info.innerHTML=`<b>${visited.size}</b> de ${N} distâncias calculadas (exata = ${N}) · <b>${path.length-1}</b> saltos · <b>${ok?'exato':'aproximado'}</b>: ${ok?'achou o vizinho mais próximo':'parou num vizinho bom, não o melhor'}.`};
 cv.addEventListener('click',e=>{const r=cv.getBoundingClientRect();query=[Math.min(1,Math.max(0,(e.clientX-r.left-12)/(r.width-24))),Math.min(1,Math.max(0,(e.clientY-r.top-12)/(r.height-24)))];go()});
 const slider=(lab,min,max,v,on)=>{const val=el('b',null,String(v));const inp=el('input',{type:'range',min,max,value:v,style:'width:100%','aria-label':lab});inp.addEventListener('input',()=>{val.textContent=inp.value;on(+inp.value)});return el('label',{class:'stack'},el('span',null,lab+' ',val),inp)};
 box.append(H('h3',null,'2 · Busca aproximada num grafo (toque no plano)'),H('p','muted','Simulação: grafo navegável de uma camada (NSW) em 2D; o HNSW real tem várias camadas e trabalha em 1.024 dimensões. Cruz vermelha: pergunta. Círculo branco: entrada. Linha azul: caminho. Anel violeta: vizinho verdadeiro.'),
  slider('Ligações por nó (m)',2,10,M,v=>{M=v;seed=99;build();go()}),slider('Candidatos mantidos (ef_search)',1,12,EF,v=>{EF=v;go()}),cv,info);
 build();requestAnimationFrame(go);new ResizeObserver(()=>{if(cv.isConnected)draw()}).observe(cv)};
})();
