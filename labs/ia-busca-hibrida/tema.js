/* Tema: Busca híbrida (BM25 + vetores). Corpus e perguntas fictícios. O BM25 é calculado de verdade; as similaridades de cosseno são uma tabela ilustrativa. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const f2=v=>v.toFixed(2).replace('.',',');
const f3=v=>v.toFixed(3).replace('.',',');

/* ---------- tokenização simples (o palco não usa stemmer: só tira acento, caixa, stopwords e o "s" final) ---------- */
const STOP=new Set('a o as os de da do das dos e em no na nos nas um uma que para com por ao se como qual quais posso me meu minha nao sim eu ele ela isso este esta diz quero consigo pode podem fica antes apos depois ate'.split(' '));
const norm=t=>t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function tok(t){return norm(t).replace(/([a-z])-(\d)/g,'$1$2').split(/[^a-z0-9]+/).filter(w=>w&&!STOP.has(w)).map(w=>w.length>3&&w.endsWith('s')?w.slice(0,-1):w)}

/* ---------- corpus fictício: base de suporte de um ERP inventado ---------- */
const DOCS=[
 ['d1','ERR-4012',true,'Erro ERR-4012 no módulo fiscal: o certificado digital venceu. Renove o certificado e reenvie a nota.'],
 ['d2','ERR-4021',true,'Erro ERR-4021 no módulo fiscal: tempo esgotado na comunicação. Aguarde e reenvie a nota.'],
 ['d3','Art. 12',true,'Art. 12. O reembolso de despesas exige comprovante em até 30 dias.'],
 ['d4','Art. 21',true,'Art. 21. Viagem internacional exige aprovação prévia da diretoria.'],
 ['d5','Desistência',true,'Desistência: o cliente pode desistir da compra em até 7 dias após o recebimento e receber o valor de volta.'],
 ['d6','Férias',true,'Férias podem ser divididas em até três períodos, com aviso ao gestor.'],
 ['d7','VPN',true,'Acesso remoto: instale o cliente VPN e use o token; a conexão fica criptografada.'],
 ['d8','Quíron',true,'Quíron é o sistema que gera os relatórios de estoque e inventário.'],
 ['d9','Senha',true,'Esqueci a senha: use Redefinir acesso na tela de login do portal.'],
 ['d10','Pedido forn.',true,'Cancelar pedido ao fornecedor: o setor de compras cancela o pedido no sistema antes do faturamento.'],
 ['d11','ERR-4012 (rev.)',false,'Erro ERR-4012 (procedimento antigo): reinstale o módulo fiscal.'],
 ['d12','Art. 21 (rev.)',false,'Art. 21 (redação revogada). Viagem internacional exige aprovação do presidente.'],
 ['d13','FAQ geral',true,'Perguntas frequentes do suporte. Erro de nota, erro de login, erro fiscal, erro de estoque: abra chamado. Sistema lento ou sistema fora do ar: aguarde. Pedido parado: fale com compras. Férias, férias vencidas e férias coletivas: fale com o RH. Reembolso: veja o regulamento; reembolso fora do prazo e reembolso de viagem: fale com o financeiro.'],
 ['d14','ERR-4120',true,'Erro ERR-4120 no módulo de estoque: pedido sem saldo de estoque.'],
 ['d15','Art. 2',true,'Art. 2. A jornada de trabalho é de oito horas diárias.'],
 ['d16','Relatórios',true,'Relatórios gerenciais: exporte relatórios de vendas em PDF pelo menu Relatórios.'],
 ['d17','Art. 12 (rev.)',false,'Art. 12 (redação revogada). O reembolso de despesas exige comprovante em até 60 dias.'],
 ['d18','Férias (rev.)',false,'Férias (regra antiga): podem ser divididas em até dois períodos.']
].map(([id,nome,vig,txt])=>({id,nome,vig,txt,t:tok(txt)}));
const DOC={};DOCS.forEach(d=>DOC[d.id]=d);
const NDOC=DOCS.length,AVG=DOCS.reduce((a,d)=>a+d.t.length,0)/NDOC;
const QS=[
 {id:'q1',txt:'erro ERR-4012',gold:'d1',tipo:'código'},
 {id:'q2',txt:'o que diz o art. 21?',gold:'d4',tipo:'nº de artigo'},
 {id:'q3',txt:'relatório do Quíron',gold:'d8',tipo:'nome próprio'},
 {id:'q4',txt:'quero cancelar o pedido que comprei',gold:'d5',tipo:'paráfrase'},
 {id:'q5',txt:'não consigo entrar no sistema',gold:'d9',tipo:'paráfrase'},
 {id:'q6',txt:'como trabalhar de casa com segurança',gold:'d7',tipo:'paráfrase'},
 {id:'q7',txt:'reembolso de despesas',gold:'d3',tipo:'termo comum'},
 {id:'q8',txt:'dividir as férias',gold:'d6',tipo:'termo comum'}].map(q=>Object.assign(q,{t:tok(q.txt)}));
const LEX=['q1','q2','q3','q7','q8'];
/* similaridade de cosseno ILUSTRATIVA: tabela fixa, não vem de um modelo */
const VS={
 q1:{d2:.82,d14:.81,d11:.80,d13:.79,d1:.77},
 q2:{d3:.84,d12:.83,d15:.82,d4:.79},
 q3:{d16:.78,d14:.72,d13:.70,d8:.66},
 q4:{d5:.81,d10:.74,d13:.55},
 q5:{d9:.80,d13:.62,d8:.52},
 q6:{d7:.79,d13:.45},
 q7:{d3:.86,d17:.85,d13:.70},
 q8:{d6:.88,d18:.87,d13:.68}};
function cosv(q,d){const v=VS[q.id][d.id];if(v!=null)return v;let h=0;for(const ch of q.id+d.id)h=(h*31+ch.charCodeAt(0))%997;return .22+(h%13)/100}

/* BM25: estatísticas (N, n, avgdl) do índice inteiro; pontua só os trechos do conjunto pesquisado */
const nDocs=term=>DOCS.filter(x=>x.t.includes(term)).length;
const idf=term=>{const n=nDocs(term);return Math.log(1+(NDOC-n+.5)/(n+.5))};
function termo(term,d,k1,b){const tf=d.t.filter(x=>x===term).length;if(!tf)return 0;const L=1-b+b*d.t.length/AVG;return idf(term)*tf*(k1+1)/(tf+k1*L)}
function bm25(q,pool,k1,b){const out={};for(const d of pool){let s=0;for(const term of new Set(q.t))s+=termo(term,d,k1,b);if(s>0)out[d.id]=s}return out}
const rank=o=>Object.keys(o).sort((a,b)=>o[b]-o[a]||(a<b?-1:1));

function busca(c,q){
 const pool=c.filtro===2?DOCS.filter(d=>d.vig):DOCS;
 const B=c.bm25?bm25(q,pool,c.k1,c.b):{};const V={};if(c.vetor)pool.forEach(d=>V[d.id]=cosv(q,d));
 const rb=rank(B).slice(0,c.cand),rv=rank(V).slice(0,c.cand);
 const F={};
 if(c.vetor&&c.bm25){
  if(c.fusao){rb.forEach((id,i)=>F[id]=(F[id]||0)+1/(c.krrf+i+1));rv.forEach((id,i)=>F[id]=(F[id]||0)+1/(c.krrf+i+1))}
  else{const ids=[...new Set([...rb,...rv])];
   const mm=(o,l)=>{const xs=l.map(id=>o[id]);const mn=Math.min(...xs),mx=Math.max(...xs);return id=>!l.includes(id)?0:(mx>mn?(o[id]-mn)/(mx-mn):1)};
   const nb=c.normaliza&&rb.length?mm(B,rb):id=>rb.includes(id)?B[id]:0, nv=c.normaliza&&rv.length?mm(V,rv):id=>rv.includes(id)?V[id]:0;
   ids.forEach(id=>F[id]=c.alpha*nv(id)+(1-c.alpha)*nb(id))}}
 else if(c.vetor)rv.forEach(id=>F[id]=V[id]);else rb.forEach(id=>F[id]=B[id]);
 let lista=rank(F);if(c.filtro===1)lista=lista.filter(id=>DOC[id].vig);
 const top=lista.slice(0,c.topk);const pos=top.indexOf(q.gold)+1;
 const revog=top.filter(id=>!DOC[id].vig).length,curto=top.length<c.topk;
 const tone=!pos||revog?'fail':curto?'mid':'ok';
 return {top,pos,revog,curto,tone,B,V,F,rb,rv}}

function consulta(P){const c=P.cfg,s=P.s,q=QS[s.i%QS.length];s.i++;
 const r=busca(c,q);const rec={n:s.i,q:q.id,pos:r.pos,revog:r.revog,curto:r.curto,tone:r.tone,top:r.top,
  bTop:r.rb.slice(0,3),vTop:r.rv.slice(0,3),bGold:r.rb.indexOf(q.gold)+1,vGold:r.rv.indexOf(q.gold)+1};
 const fim=()=>{s.ult=rec;s.hist.push(rec);if(s.hist.length>40)s.hist.shift();
  P.count('cons');if(rec.revog)P.count('revog');if(rec.curto)P.count('curto');P.win('q',rec.tone);
  P.log('consulta',{q:q.id,pos:rec.pos,top:rec.top.join(','),tone:rec.tone})};
 let pend=0;const junta=()=>{if(--pend>0)return;
  const pos=()=>P.send('fusao','topk',rec.tone,()=>P.send('topk','gab',rec.tone,fim));
  if(c.filtro===1)P.send('filtro','fusao','mid',pos);else pos()};
 const tom=(lista,g)=>!lista.length?'blocked':g?'ok':'fail';
 if(c.filtro===2){if(c.bm25)P.send('filtro','bm25','ok');if(c.vetor)P.send('filtro','ann','ok')}
 if(c.bm25){pend++;P.send('perg','tok','ok',()=>P.send('tok','bm25','ok',()=>P.send('bm25','fusao',tom(r.rb,rec.bGold),junta)))}
 if(c.vetor){pend++;P.send('perg','emb','ok',()=>P.send('emb','ann','ok',()=>P.send('ann','fusao',tom(r.rv,rec.vGold),junta)))}
 if(!pend)fim()}

const ult=(P,n)=>(P.s.hist||[]).slice(-n);
const recall=h=>h.length?h.filter(r=>r.pos).length/h.length:0;
const mrr=h=>h.length?h.reduce((a,r)=>a+(r.pos?1/r.pos:0),0)/h.length:0;
const todosOk=(P,n)=>{const h=ult(P,n);return h.length>=n&&h.every(r=>r.tone==='ok')};
const pctS=v=>Math.round(v*100)+'%';
const FIL=['sem filtro','depois (pós)','antes (pré)'];
const fusaoTxt=c=>!(c.vetor&&c.bm25)?(c.vetor?'só vetor':c.bm25?'só BM25':'nada'):c.fusao?'RRF k='+c.krrf:'α='+String(c.alpha).replace('0.','.')+(c.normaliza?' min-max':' crua');

const palco={
 nodes:[
  {id:'perg',label:'Pergunta',x:.1,y:.16},{id:'tok',label:'Tokens',x:.36,y:.16},{id:'bm25',label:'BM25',x:.62,y:.16},{id:'filtro',label:'Filtro',x:.88,y:.16},
  {id:'emb',label:'Embedder',x:.36,y:.5},{id:'ann',label:'Vetores',x:.62,y:.5},{id:'fusao',label:'Fusão',x:.88,y:.5},
  {id:'topk',label:'Top-k',x:.62,y:.84},{id:'gab',label:'Gabarito',x:.88,y:.84}],
 edges:[{from:'perg',to:'tok',show:c=>c.bm25},{from:'tok',to:'bm25',show:c=>c.bm25},{from:'perg',to:'emb',show:c=>c.vetor},{from:'emb',to:'ann',show:c=>c.vetor},
  {from:'bm25',to:'fusao',show:c=>c.bm25},{from:'ann',to:'fusao',show:c=>c.vetor},
  {from:'filtro',to:'bm25',dash:true,show:c=>c.filtro===2&&c.bm25},{from:'filtro',to:'ann',dash:true,bend:.12,show:c=>c.filtro===2&&c.vetor},{from:'filtro',to:'fusao',dash:true,show:c=>c.filtro===1},
  {from:'fusao',to:'topk'},{from:'topk',to:'gab'}],
 defaults:{vetor:true,bm25:true,fusao:true,krrf:60,alpha:.5,normaliza:true,k1:1.2,b:.75,filtro:2,cand:5,topk:3},
 controls:[
  {type:'toggle',key:'vetor',label:'Busca vetorial'},
  {type:'toggle',key:'bm25',label:'Busca lexical (BM25)'},
  {type:'toggle',key:'fusao',label:'Fusão',onTxt:'RRF (por posição)',offTxt:'soma ponderada de scores'},
  {type:'range',key:'krrf',label:'k do RRF',min:1,max:100,fmt:v=>String(v)},
  {type:'range',key:'alpha',label:'Peso do vetor na soma (α)',min:0,max:1,step:.1,fmt:v=>v.toFixed(1).replace('.',',')},
  {type:'toggle',key:'normaliza',label:'Normalizar scores (min-max) antes de somar'},
  {type:'range',key:'k1',label:'BM25 k1 (saturação do tf)',min:0,max:3,step:.2,fmt:v=>v.toFixed(1).replace('.',',')},
  {type:'range',key:'b',label:'BM25 b (normalização de tamanho)',min:0,max:1,step:.25,fmt:v=>v.toFixed(2).replace('.',',')},
  {type:'range',key:'filtro',label:'Filtro vigente = true',min:0,max:2,fmt:v=>FIL[v]},
  {type:'range',key:'cand',label:'Candidatos por busca (N)',min:2,max:10},
  {type:'range',key:'topk',label:'Top-k entregue ao LLM',min:1,max:5}],
 presets:[
  {label:'Híbrida padrão (RRF, filtro antes)',cfg:{}},
  {label:'Só vetor',cfg:{bm25:false}},
  {label:'Só BM25',cfg:{vetor:false}},
  {label:'Somar scores crus',cfg:{fusao:false,normaliza:false}},
  {label:'Sem filtro de vigência',cfg:{filtro:0}},
  {label:'Filtro depois, 3 candidatos',cfg:{filtro:1,cand:3}},
  {label:'Só BM25 com b = 0',cfg:{vetor:false,b:0}},
  {label:'Orçamento de 1 trecho',cfg:{topk:1}}],
 counters:[
  {key:'recC',label:'Recall@k (últimas 8)',get:P=>P.s.hist&&P.s.hist.length?pctS(recall(ult(P,8))):'—',dep:['cons']},
  {key:'mrrC',label:'MRR@k (últimas 8)',get:P=>P.s.hist&&P.s.hist.length?f2(mrr(ult(P,8))):'—',dep:['cons']},
  {key:'cons',label:'Consultas'},
  {key:'revog',label:'Revogadas no top-k',tone:'fail'},
  {key:'curto',label:'Top-k incompleto',tone:'mid'},
  {key:'posC',label:'Gabarito (última)',get:P=>{const u=P.s.ult;return !u?'—':u.pos?u.pos+'º':'fora'},dep:['cons']}],
 windows:[{key:'q',label:'Últimas consultas (1 rodada = 8)',size:8}],
 legend:[['ok','gabarito no top-k, sem revogada'],['mid','top-k incompleto (filtro depois)'],['fail','gabarito fora ou revogada no top-k'],['mute','lista vazia']],
 configNome:'busca.yml (simulação)',
 init(){return {i:0,hist:[],ult:null}},
 tick(P){P.every('q',1.2,()=>consulta(P))},
 paint(P){const c=P.cfg,u=P.s.ult,q=u?QS.find(x=>x.id===u.q):null;
  P.node('perg',{st:'on',sub:q?q.tipo:'8 perguntas'});
  P.node('tok',{st:c.bm25?'on':'off',sub:c.bm25?(q?q.t.length+' termos':'termos'):'—'});
  P.node('bm25',{st:!c.bm25?'off':c.b<.5||c.k1<.4?'mid':'on',sub:c.bm25?'k1='+String(c.k1).replace('.',',')+' b='+String(c.b).replace('.',','):'desligado'});
  P.node('filtro',{st:c.filtro===0?'alert':c.filtro===1?'mid':'on',sub:['sem filtro','depois','antes'][c.filtro]});
  P.node('emb',{st:c.vetor?'on':'off',sub:c.vetor?'cosseno':'desligado'});
  P.node('ann',{st:c.vetor?'on':'off',sub:c.vetor?'top '+c.cand:'—'});
  P.node('fusao',{st:!(c.vetor&&c.bm25)?'idle':!c.fusao&&!c.normaliza?'alert':'on',sub:fusaoTxt(c)});
  P.node('topk',{st:!u?'idle':u.curto?'mid':'on',sub:'k = '+c.topk+(u&&u.curto?' · '+u.top.length+' só':'')});
  P.node('gab',{st:!u?'idle':u.tone==='ok'?'on':u.tone==='mid'?'mid':'alert',sub:!u?'—':u.revog?'revogada!':u.pos?'posição '+u.pos:'faltou'})},
 configText(c){const L=['# busca.yml (simulação didática; corpus fictício de 18 trechos)','busca:'];
  L.push('  lexical: '+(c.bm25?'bm25   # k1='+c.k1+', b='+c.b:'desligada'));
  L.push('  vetorial: '+(c.vetor?'cosseno   # similaridades ilustrativas':'desligada'));
  L.push('  candidatos_por_busca: '+c.cand);
  if(c.vetor&&c.bm25)L.push(c.fusao?'  fusao: rrf   # score = soma de 1/('+c.krrf+' + posição)':'  fusao: soma   # '+c.alpha.toFixed(1)+' * vetor + '+(1-c.alpha).toFixed(1)+' * bm25'+(c.normaliza?' (min-max)':' (scores crus!)'));
  else L.push('  fusao: nenhuma   # uma busca só');
  L.push('  filtro: '+(c.filtro===0?'nenhum':c.filtro===1?'vigente = true   # DEPOIS da fusão':'vigente = true   # ANTES: só trechos vigentes são buscados'));
  L.push('  top_k: '+c.topk+'   # trechos que vão para o prompt');
  L.push('avaliacao: 8 perguntas com gabarito, recall@k e MRR@k');
  return L.join('\n')},
 leitura(P){const u=P.s.ult,c=P.cfg;if(!u)return 'Aguardando a primeira consulta…';const q=QS.find(x=>x.id===u.q);
  const nm=id=>DOC[id].nome+(DOC[id].vig?'':' ⚠');
  const t=[`Consulta <b>“${q.txt}”</b> (${q.tipo}), gabarito <b>${DOC[q.gold].nome}</b>.`];
  if(c.bm25)t.push(`BM25: ${u.bTop.length?u.bTop.map(nm).join(', '):'<b>nenhum termo casou</b>'}${u.bGold?` (gabarito em ${u.bGold}º)`:' (gabarito fora)'}.`);
  if(c.vetor)t.push(`Vetor: ${u.vTop.map(nm).join(', ')}${u.vGold?` (gabarito em ${u.vGold}º)`:' (gabarito fora)'}.`);
  t.push(`Top-${c.topk}: ${u.top.length?u.top.map(nm).join(', '):'vazio'} → <b>${u.tone==='ok'?'gabarito em '+u.pos+'º':u.revog?'trecho revogado entregue ao LLM':u.pos?'gabarito em '+u.pos+'º, mas top-k incompleto':'gabarito ficou de fora'}</b>.`);
  const h=ult(P,8);t.push(`Últimas ${h.length}: recall@${c.topk} <b>${pctS(recall(h))}</b>, MRR@${c.topk} <b>${f2(mrr(h))}</b>.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_TSV=`-- Postgres: coluna de busca textual + índices (pgvector instalado)
ALTER TABLE trecho ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('portuguese', conteudo)) STORED;
CREATE INDEX ON trecho USING gin (tsv);
CREATE INDEX ON trecho USING hnsw (embedding vector_cosine_ops);

-- como o parser quebrou o código?
SELECT alias, token, lexemes
FROM ts_debug('portuguese', 'ERR-4012 art. 21');
-- ERR -> {err}   -4012 -> {-4012}   art -> {art}   21 -> {21}`;
const CODE_RRF_SQL=`-- $1 = texto da pergunta, $2 = embedding da pergunta
WITH lex AS (
  SELECT id, row_number() OVER (ORDER BY ts_rank(tsv, q) DESC) AS r
  FROM trecho, websearch_to_tsquery('portuguese', $1) AS q
  WHERE tsv @@ q AND vigente
  LIMIT 20
), vec AS (
  SELECT id, row_number() OVER (ORDER BY embedding <=> $2) AS r
  FROM (SELECT id, embedding FROM trecho
        WHERE vigente
        ORDER BY embedding <=> $2
        LIMIT 20) AS cand
)
SELECT id,
       COALESCE(1.0 / (60 + lex.r), 0) + COALESCE(1.0 / (60 + vec.r), 0) AS rrf
FROM lex FULL OUTER JOIN vec USING (id)
ORDER BY rrf DESC
LIMIT 5;`;
const CODE_RRF_PY=`def rrf(*rankings, k=60):
    score = {}
    for ranking in rankings:
        for pos, doc_id in enumerate(ranking, start=1):
            score[doc_id] = score.get(doc_id, 0.0) + 1 / (k + pos)
    return sorted(score, key=score.get, reverse=True)

rrf(["A", "B", "X"], ["B", "C", "A", "X"])
# ['B', 'A', 'X', 'C']`;
const CODE_MM=`def min_max(scores):
    lo, hi = min(scores.values()), max(scores.values())
    if hi == lo:
        return {d: 1.0 for d in scores}
    return {d: (s - lo) / (hi - lo) for d, s in scores.items()}

# final = alfa * min_max(cosseno) + (1 - alfa) * min_max(bm25)
# (documento ausente de uma lista entra com 0 nela)`;
const CODE_EVAL=`def avaliar(buscar, perguntas, k=3):
    acertos, rr = 0, 0.0
    for p in perguntas:
        ids = buscar(p["texto"])[:k]          # ids em ordem
        if p["gabarito"] in ids:
            acertos += 1
            rr += 1 / (ids.index(p["gabarito"]) + 1)
    n = len(perguntas)
    return {"recall@k": acertos / n, "mrr@k": rr / n}`;

const CON=[
 ['Busca lexical','Ranqueia pelos termos que aparecem literalmente na pergunta e no trecho.','Usa um índice invertido (termo → lista de trechos). Acerta o que é literal: códigos, siglas, números, nomes próprios, termos raros. Erra quando a pergunta usa outras palavras para a mesma ideia: não existe “comprei” em “desistir da compra”.','Ctrl+F com contagem e peso para palavras raras.'],
 ['BM25','Função de ranqueamento lexical: soma, para cada termo da pergunta, IDF × parte do tf saturada e normalizada pelo tamanho.','Três ideias: termo raro vale mais (IDF), repetir o termo ajuda cada vez menos (saturação com k1) e trecho longo não ganha só por ser longo (normalização com b). Padrões usuais: k1 = 1,2 e b = 0,75.','Três ajustes sobre o Ctrl+F: raridade, saturação e tamanho.'],
 ['Busca vetorial','Ranqueia por proximidade entre embeddings (lab Embeddings).','Acerta paráfrase e sinônimo. Erra em literais: “ERR-4012” e “ERR-4021” ficam quase no mesmo lugar do espaço; um nome próprio que o modelo nunca viu vira um vetor genérico.','Entende o sentido, mas lê números “de relance”.'],
 ['RRF','Reciprocal Rank Fusion: score(d) = Σ 1/(k + posição de d em cada lista). k = 60 no artigo original.','Usa só posições, então não importa a escala de cada busca. Recompensa consenso: aparecer no meio das duas listas pode valer mais que o 1º lugar em só uma.','Votação por posição, sem olhar a nota.'],
 ['Soma ponderada','final = α · score_vetor + (1 − α) · score_BM25.','Só faz sentido com scores na mesma escala (normalizados por consulta: min-max, z-score…). BM25 não tem teto e varia por consulta; cosseno fica numa faixa estreita. Sem normalizar, o BM25 decide quase sozinho. α precisa ser calibrado com um conjunto de avaliação.','Somar nota de 0 a 10 com nota de 0 a 1.'],
 ['Filtro de metadados','Restrição por atributo (vigente, tenant, idioma, permissão).','Antes (pré-filtro): a busca só considera trechos permitidos. Depois (pós-filtro): busca, funde e depois descarta; sobra menos que k se os candidatos eram ruins. Permissão de acesso nunca pode depender de pós-filtro com poucos candidatos “dar sorte”.','Separar as gavetas antes de procurar × procurar em tudo e jogar fora o que não pode.'],
 ['Recall@k e MRR@k','Recall@k: fração das perguntas cujo trecho relevante apareceu no top-k. MRR@k: média de 1/posição do primeiro relevante (0 se ficou fora).','Com um único trecho relevante por pergunta, recall@k vira taxa de acerto (hit rate). Recall@k diz se o trecho chegou ao prompt; MRR diz se chegou no alto. Meça por tipo de pergunta, não só a média.','Recall: entrou na lista? MRR: em que lugar?']];

window.TEMA={
id:'ia-busca-hibrida',titulo:'Busca híbrida: BM25 + vetores',curto:'Busca híbrida',alvo:4,
premissa:'Nível assumido: dev que já fez os labs Embeddings (vetores, cosseno, HNSW) e RAG ponta a ponta. Aqui o recorte é só a recuperação híbrida: onde cada busca falha, o BM25 por dentro, como fundir rankings, filtros e avaliação. Corpus e perguntas são fictícios (base de suporte de um ERP inventado: 18 trechos, 8 perguntas com gabarito). O BM25 do palco é calculado de verdade, com a fórmula mostrada; as similaridades de cosseno são uma tabela ilustrativa, não saem de um modelo.',
palco,
inicio:{titulo:'Duas buscas que erram em lugares diferentes',
 lead:'A busca vetorial entende que “quero cancelar o que comprei” fala de desistência, mas confunde ERR-4012 com ERR-4021. O BM25 acerta o código na hora, mas não acha nada para “trabalhar de casa com segurança” se o trecho só fala em VPN. Busca híbrida é rodar as duas e fundir os rankings, de um jeito que uma não estrague a outra, e provar com um conjunto de perguntas que a mistura ficou melhor que cada parte.',
 pontos:[['Por que existe','Perguntas reais misturam os dois tipos: literais (códigos, siglas, números de artigo, nomes próprios, termos raros) e paráfrases. Cada busca sozinha perde uma família inteira.'],
  ['O que você vai treinar','Prever qual busca falha em cada pergunta, calcular BM25 à mão, escolher entre RRF e soma ponderada, decidir filtro antes ou depois e medir com recall@k e MRR.'],
  ['A propriedade a preservar','O trecho vigente certo chega ao top-k que vai para o prompt, e nenhum trecho revogado chega.'],
  ['O que não é','Não ensina chunking nem geração (lab RAG), nem embeddings e HNSW (lab Embeddings), nem reranker com cross-encoder.'],
  ['O palco','Cada consulta sai da Pergunta por dois caminhos: Tokens → BM25 (em cima) e Embedder → Vetores (no meio). A Fusão junta as listas, o Filtro age antes ou depois, o Top-k vai para o prompt e o Gabarito diz se o trecho certo chegou.']]},
labIntro:'Mexa nos controles: ligue e desligue cada busca, troque a fusão, ajuste k1 e b, mude o filtro e o tamanho do top-k. As 8 perguntas rodam em ciclo; os contadores medem a última rodada. Abaixo, a bancada mostra a conta do BM25 e da fusão para a pergunta que você escolher.',

context:[
 {titulo:'Só vetor: códigos e nomes somem',cfg:{bm25:false},texto:'Base de suporte fictícia, 8 perguntas com gabarito, só busca vetorial. “erro ERR-4012” volta ERR-4021 e ERR-4120 antes do certo; “relatório do Quíron” volta o trecho genérico de relatórios.',olhe:'o Recall@k em 75% e o Gabarito vermelho nas perguntas de código e nome próprio.',foco:['ann','gab']},
 {titulo:'Só BM25: paráfrases somem',cfg:{vetor:false},texto:'Agora só lexical. Códigos e artigos acertam em 1º. Mas “trabalhar de casa com segurança” não tem nenhuma palavra em comum com o trecho da VPN, e “cancelar o pedido” casa com o trecho de pedido ao fornecedor.',olhe:'tokens cinza (lista vazia) saindo do BM25 e o Top-k incompleto.',foco:['tok','bm25']},
 {titulo:'Híbrida com RRF',cfg:{},texto:'As duas buscas rodam, cada uma devolve 5 candidatos, e o RRF soma 1/(60 + posição). Nenhuma escala de score é comparada: só posições. As 8 perguntas acertam no top-3.',olhe:'Recall@k em 100% e MRR perto de 0,71: algumas respostas certas chegam em 2º ou 3º.',foco:['fusao','topk']},
 {titulo:'Somar scores crus: o BM25 grita mais alto',cfg:{fusao:false,normaliza:false},texto:'Alguém troca o RRF por 0,5 × cosseno + 0,5 × BM25, sem normalizar. O BM25 vai a 5 ou mais; o cosseno fica entre 0,2 e 0,9. A soma vira, na prática, só BM25, e as paráfrases voltam a falhar.',olhe:'o nó Fusão em alerta e o recall caindo para 75%.',foco:['fusao','bm25']},
 {titulo:'Sem filtro: a regra revogada volta',cfg:{filtro:0},texto:'O corpus tem redações revogadas quase idênticas às vigentes. Sem filtro, elas competem e entram no top-k: o LLM pode citar o prazo antigo de 60 dias.',olhe:'o contador “Revogadas no top-k” subindo.',foco:['filtro','gab']},
 {titulo:'Filtro depois, poucos candidatos',cfg:{filtro:1,cand:3},texto:'Filtrar depois da fusão, com só 3 candidatos por busca: as revogadas ocupam vagas e, quando são descartadas, sobra menos que k. Recuperação: filtrar antes, ou buscar mais candidatos antes de filtrar.',olhe:'tokens violeta saindo do Filtro e o contador “Top-k incompleto”.',foco:['filtro','topk']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../embeddings/">Embeddings</a> (cosseno, HNSW, filtro por metadados) e <a href="../rag/">RAG ponta a ponta</a> (chunking, top-k, citação). Para montar o conjunto de avaliação com mais rigor, veja <a href="../evals/">Evals</a>. <b>Este lab não ensina</b> chunking, geração, reranker nem como treinar embeddings. <b>Propriedade a preservar:</b> o trecho vigente certo está no top-k entregue ao prompt e nenhum trecho revogado está.</p>'],
  ['Onde a busca só por vetor falha','<p>O embedding resume o trecho inteiro num ponto. Detalhes literais pesam pouco nesse resumo:</p><ul><li><b>Códigos:</b> ERR-4012, ERR-4021 e ERR-4120 viram vetores quase iguais.</li><li><b>Números de artigo:</b> “art. 12” e “art. 21” falam do mesmo regulamento.</li><li><b>Nomes próprios e termos raros:</b> um nome interno (“Quíron”) que o modelo nunca viu não carrega sentido; o vetor puxa trechos genéricos do mesmo assunto.</li><li><b>Siglas:</b> a mesma sigla pode significar coisas diferentes em empresas diferentes.</li></ul><p>A falha é silenciosa: a busca devolve algo parecido, com score alto.</p>'],
  ['Onde a busca lexical falha','<p>Ela só vê os termos que estão escritos. Falha com:</p><ul><li><b>Sinônimo e paráfrase:</b> “trabalhar de casa com segurança” × “acesso remoto pela VPN”.</li><li><b>Armadilha lexical:</b> “cancelar o pedido que comprei” casa com “cancelar pedido ao fornecedor”, que é outro assunto.</li><li><b>Flexões:</b> sem stemmer, “dividir” não casa com “divididas”. O Postgres com a configuração <code>portuguese</code> reduz palavras a radicais (“comprei” e “compras” viram <code>compr</code>), o que ajuda e também cria armadilhas.</li></ul>'],
  ['BM25 por dentro','<p>Para uma pergunta Q com termos q e um trecho D:</p><p><code>score(D,Q) = Σ IDF(q) · tf·(k1+1) / (tf + k1·(1 − b + b·|D|/avgdl))</code></p><p><code>IDF(q) = ln(1 + (N − n + 0,5) / (n + 0,5))</code></p><ul><li><b>tf</b>: quantas vezes q aparece em D. <b>|D|</b>: tamanho de D em termos. <b>avgdl</b>: tamanho médio. <b>N</b>: trechos no índice. <b>n</b>: trechos que contêm q.</li><li><b>IDF</b>: termo raro vale mais. A forma com “1 +” (usada no Lucene/Elasticsearch) nunca fica negativa; a forma clássica <code>ln((N − n + 0,5)/(n + 0,5))</code> fica negativa para termos em mais da metade dos trechos.</li><li><b>k1</b> satura o tf: com k1 = 1,2, tf = 1 vale 1,000; tf = 2 vale 1,375; tf = 10 vale 1,964; o teto é k1 + 1 = 2,2. Com k1 = 0, só importa se o termo aparece. Repetir palavra rende cada vez menos.</li><li><b>b</b> normaliza o tamanho: com b = 0 o tamanho é ignorado; com b = 1 a normalização é total. Trecho com o dobro do tamanho médio, tf = 1, k1 = 1,2: b = 0 → 1,000; b = 0,75 → 0,710; b = 1 → 0,647.</li></ul><p>Algumas implementações tiram o fator (k1+1) do numerador; como é constante, a ordem não muda.</p>'],
  ['RRF e por que escalas diferentes atrapalham','<p><b>RRF</b> (Cormack, Clarke e Büttcher, 2009): <code>score(d) = Σ 1/(k + posição)</code>, com k = 60 no artigo. Exemplo com k = 60: A é 1º no BM25 e 3º no vetor → 1/61 + 1/63 = 0,03227. B é 2º e 1º → 0,03252. D é 1º só no BM25 → 0,01639. X é 3º e 4º → 0,03150. <b>Consenso vence:</b> X, mediano nas duas, fica bem acima de D, campeão de uma lista só.</p><p><b>Soma de scores</b>: no palco, para “quero cancelar o pedido que comprei”, a armadilha (pedido ao fornecedor) tem BM25 5,08 e cosseno 0,74; o gabarito tem BM25 0 e cosseno 0,81. Com 0,5/0,5 sem normalizar: 2,908 contra 0,405. O BM25 decide. Normalizando por consulta (min-max), as duas escalas vão para [0, 1] e o gabarito sobe para 2º.</p><p>Min-max também tem limites: depende do pior e do melhor candidato daquela consulta, e uma lista com um só resultado vira 1,0 cheio.</p>'],
  ['Filtros antes × depois','<p><b>Antes (pré-filtro):</b> a busca só enxerga trechos que passam no filtro. Lista sempre cheia, mas a implementação precisa suportar isso de forma eficiente. <b>Depois (pós-filtro):</b> busca, funde e descarta. Simples, mas se os N candidatos estavam cheios de itens filtrados, sobra menos que k.</p><p>Cuidado prático: no pgvector, um <code>WHERE</code> junto de um índice aproximado (HNSW) é aplicado <b>depois</b> da varredura do índice; com filtro seletivo, volta menos linhas que o <code>LIMIT</code>. Versões recentes têm varredura iterativa para isso: confira a documentação da sua versão.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto + presets “Só vetor” e “Só BM25”: anote quais perguntas cada um erra.</li><li>Passos “BM25 por dentro” + bancada do Lab: refaça a conta de uma pergunta à mão.</li><li>Passos “Fusão, filtro e avaliação” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Só vetor','Perguntas em linguagem natural, paráfrases, vocabulário do usuário diferente do documento; poucos literais.','Corpus cheio de códigos, siglas, números de artigo, nomes internos.','Uma infraestrutura só; perde literais em silêncio (devolve algo parecido com score alto).'],
   ['Só BM25 (lexical)','Busca por código, SKU, nome de arquivo, log; usuários que digitam o termo exato; sem orçamento para embeddings.','Perguntas abertas, sinônimos, perguntas em outro idioma que não o do documento.','Barato, explicável e sem modelo; perde paráfrase, e depende de tokenização e stemmer adequados aos seus códigos.'],
   ['Híbrida com RRF','Mistura dos dois tipos de pergunta; sem conjunto de avaliação grande para calibrar pesos; escalas de score instáveis.','Uma das buscas é claramente inútil para o seu corpus (só soma ruído); latência extra inaceitável.','Robusta sem calibrar; ignora a margem entre scores e recompensa consenso, o que pode empurrar o acerto exclusivo de uma busca para baixo.'],
   ['Híbrida com soma ponderada normalizada','Há conjunto de avaliação para calibrar α e você precisa da melhor ordem no topo (top-k pequeno).','Sem avaliação (α vira chute); scores crus sem normalização.','Pode superar o RRF depois de calibrada; α e normalização mudam com corpus, modelo e analisador, e precisam ser revalidados.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Escala de score ignorada','<p><b>Como acontece:</b> soma de BM25 cru com cosseno. <b>Impacto:</b> a híbrida vira lexical; paráfrases voltam a falhar sem erro. <b>Detecção:</b> recall por tipo de pergunta (paráfrases caem) e comparação com “só BM25”: se são iguais, a fusão não está fazendo nada. <b>Recuperação:</b> RRF, ou normalizar por consulta e calibrar α num conjunto de avaliação.</p>'],
   ['Pós-filtro com poucos candidatos','<p><b>Como acontece:</b> filtro de vigência ou de tenant aplicado depois do top-N. <b>Impacto:</b> top-k incompleto ou sem o trecho certo; em filtro de permissão, a tentação é afrouxar o filtro, o que vaza dados. <b>Detecção:</b> contar quantos itens o filtro removeu e quantos sobraram por consulta. <b>Recuperação:</b> pré-filtro, ou aumentar N antes de filtrar. Permissão sempre como pré-filtro ou na própria consulta.</p>'],
   ['Analisador lexical incompatível com seus literais','<p>O parser do Postgres quebra “ERR-4012” em <code>err</code> e <code>-4012</code> (inteiro com sinal); stemmers juntam palavras que não deviam. <b>Detecção:</b> <code>ts_debug</code> (Postgres) ou a API de análise do seu motor sobre os códigos reais. <b>Recuperação:</b> normalizar códigos na ingestão e na consulta do mesmo jeito, ou um campo separado sem stemmer para identificadores.</p>'],
   ['Custo operacional','<p>Dois índices para manter em sincronia (texto e vetor), duas consultas por pergunta (latência ≈ a mais lenta das duas, se em paralelo, mais a fusão), conjunto de avaliação para manter vivo e reavaliação a cada troca de modelo de embedding, analisador ou chunking.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual recuperação preserva o trecho certo no top-k? Pense antes de abrir.',itens:[
   ['Busca interna de logs e chamados por código de erro e ID de pedido; quase ninguém escreve frases.','Só BM25 (lexical)','O que importa é o literal; embeddings acrescentam custo sem ganho. Cuide do analisador para não quebrar os IDs.'],
   ['Assistente de RH com regulamento (artigos numerados) e perguntas livres dos funcionários.','Híbrida com RRF','Mistura de “art. 21” com “posso dividir minhas férias?”; RRF funciona sem calibrar pesos.'],
   ['Busca de produtos com top-2 no prompt, 500 perguntas rotuladas e um time que mede toda semana.','Híbrida com soma ponderada normalizada','Com avaliação, α calibrado pode colocar o certo mais no alto; com top-k pequeno, a posição vale muito.'],
   ['FAQ de 40 perguntas escritas pelo próprio usuário final, sem códigos nem nomes internos.','Só vetor','O problema é paráfrase; um índice lexical acrescentaria operação sem ganho provável. Meça antes de decidir.']]}]},
 {tipo:'tabela',titulo:'BM25 à mão (confira com a bancada do Lab)',head:['Passo','Conta'],rows:[
  ['Corpus','A = [erro, err4012, certificado, fiscal] (4 termos) · B = [erro, err4021, tempo, fiscal, nota, reenvio] (6) · C = [reembolso, despesa, comprovante, prazo, dia] (5). N = 3, avgdl = 5.'],
  ['Pergunta','“erro ERR-4012” → [erro, err4012]. k1 = 1,2; b = 0,75.'],
  ['IDF','erro: n = 2 → ln(1 + 1,5/2,5) = ln 1,6 = <b>0,470</b>. err4012: n = 1 → ln(1 + 2,5/1,5) = ln 2,667 = <b>0,981</b>.'],
  ['Normalização de A','1 − 0,75 + 0,75 · 4/5 = <b>0,85</b> → parte do tf (tf = 1): 2,2 / (1 + 1,2 · 0,85) = 2,2 / 2,02 = <b>1,089</b>.'],
  ['Score de A','1,089 · (0,470 + 0,981) = <b>1,580</b>.'],
  ['Score de B','Normalização 1 − 0,75 + 0,75 · 6/5 = 1,15 → 2,2 / 2,38 = 0,924 → só “erro” casa: 0,924 · 0,470 = <b>0,434</b>.'],
  ['Score de C','Nenhum termo em comum: 0 (C nem entra na lista).'],
  ['IDF clássico','Sem o “1 +”: erro → ln(1,5/2,5) = −0,511 (negativo, termo em 2 de 3 trechos).']],nota:'Contas conferidas com script. Valores arredondados em 3 casas.'},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Corpus e perguntas do palco (fictícios)',head:['Pergunta','Tipo','Gabarito'],rows:QS.map(q=>['“'+q.txt+'”',q.tipo,DOC[q.gold].nome+': '+DOC[q.gold].txt]),nota:'Além dos gabaritos, o corpus tem armadilhas: códigos parecidos (ERR-4021, ERR-4120), artigos vizinhos (Art. 2, Art. 12), um trecho de “pedido ao fornecedor”, uma FAQ longa que repete termos comuns e três redações revogadas (marcadas ⚠ na leitura do Lab).'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['“Híbrida” × reranker','Híbrida combina duas buscas de primeiro estágio. Reranker reordena candidatos já recuperados com um modelo mais caro. Dá para usar os dois.'],
  ['ts_rank × BM25','No Postgres, <code>ts_rank</code> e <code>ts_rank_cd</code> olham frequência, proximidade e estrutura dentro do próprio documento; não há IDF calculado sobre o corpus. Não é BM25.'],
  ['Recall@k × recall do índice ANN','Recall@k aqui mede se o trecho relevante chegou ao top-k. O “recall” do HNSW (lab Embeddings) mede se a busca aproximada achou os mesmos vizinhos da busca exata.'],
  ['Mais candidatos × melhor resultado','Mais candidatos ajudam o pós-filtro, mas no RRF também trazem mais ruído que pode ganhar por consenso. Meça.']]}],

passosCfg:{},
passos:[
 {titulo:'Uma consulta híbrida, do texto ao top-k',intro:'O caminho de “erro ERR-4012” pelo palco e o que existe de equivalente no Postgres.',passos:fl([
  ['Tokenizar a pergunta','O analisador lexical decide o que é um termo. No palco: sem acento, minúsculas, sem stopwords, “ERR-4012” vira <code>err4012</code>. No Postgres, o parser separa <code>err</code> e <code>-4012</code>. Confira com seus códigos reais.',CODE_TSV],
  ['BM25 pontua os trechos','Cada termo soma IDF × tf saturado (k1) e normalizado pelo tamanho (b). <code>err4012</code> é raro: IDF alto. <code>erro</code> está em vários trechos: IDF baixo.',null],
  ['O embedder e a busca vetorial','A mesma pergunta vira vetor; os N vizinhos mais próximos por cosseno saem do índice vetorial (lab Embeddings).',null],
  ['Filtro de metadados','Antes: as duas buscas só enxergam trechos vigentes. Depois: busca tudo, funde e descarta os revogados.',null],
  ['Fundir os rankings','RRF soma 1/(k + posição) de cada lista. Não compara score de BM25 com cosseno. No Postgres dá para fazer em SQL com duas CTEs.',CODE_RRF_SQL],
  ['Top-k e gabarito','Os k primeiros vão para o prompt. Na avaliação, conferimos se o trecho do gabarito está entre eles e em que posição.',null]],
  [{foco:['perg','tok'],caminho:['perg','tok']},{foco:['bm25'],caminho:['tok','bm25']},{foco:['emb','ann'],caminho:['perg','emb','ann']},{foco:['filtro'],caminho:['filtro','ann'],tipo:'mid'},{foco:['fusao'],caminho:['bm25','fusao']},{foco:['topk','gab'],caminho:['fusao','topk','gab']}])},
 {titulo:'Fusão, filtro e avaliação',intro:'Como escolher a fusão e provar que ela melhorou alguma coisa.',passos:fl([
  ['RRF em 6 linhas','Só posições. k grande achata as diferenças entre posições; k pequeno dá mais peso ao topo de cada lista.',CODE_RRF_PY],
  ['Soma ponderada exige normalizar','BM25 não tem teto; cosseno vive numa faixa estreita. Normalize por consulta e só então pondere.',CODE_MM],
  ['Montar o conjunto de avaliação','Perguntas reais (ou realistas) com o trecho certo marcado, separadas por tipo: código, número, nome, paráfrase, termo comum. Oito é pouco: aqui é só para caber na tela.',null],
  ['Medir recall@k e MRR@k','Recall@k: o certo chegou ao prompt? MRR@k: em que posição? Compare só vetor, só BM25 e as fusões no mesmo conjunto.',CODE_EVAL],
  ['Não ajustar no mesmo conjunto que valida','Calibrar α ou k1/b nas mesmas perguntas que você usa para provar o ganho superestima o resultado. Separe um conjunto de ajuste e outro de teste.',null],
  ['Vigiar em produção','Reavalie a cada troca de modelo, analisador ou chunking. Logue as duas listas e a final para investigar perguntas que falharam.',null]],
  [{foco:['fusao'],caminho:['ann','fusao']},{foco:['fusao','bm25']},{foco:['perg','gab']},{foco:['gab','topk'],caminho:['topk','gab']},{foco:['bm25','fusao']},{foco:['gab']}])}],

cenarios:[
 Q('Híbrida com RRF (k = 60), 5 candidatos por busca, filtro antes, top-3. Depois de uma rodada das 8 perguntas, o que os contadores mostram?',['Recall 100% e MRR 1,00','Recall 100% e MRR abaixo de 1: alguns certos em 2º ou 3º','Recall 75%: os códigos falham','Recall 62%: as paráfrases falham'],1,
  'Todas as 8 entram no top-3, mas o RRF põe o gabarito em 2º ou 3º em algumas (artigo, nome próprio, paráfrases). Recall diz que chegou; MRR diz que não chegou no topo.',
  {titulo:'Caminho feliz',situacao:'Configuração padrão do palco.',skill:'avaliar',setup:{},rotulo:'híbrida padrão',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const h=ult(P,8);return `Recall@3 ${pctS(recall(h))}, MRR@3 ${f2(mrr(h))}. Posições: ${h.map(r=>r.q+'→'+(r.pos||'fora')).join(', ')}.`},
   erros:['Achar que recall 100% significa ranking perfeito.','Olhar só a média e não as posições por pergunta.']}),
 Q('Só busca vetorial. Quais perguntas ficam fora do top-3?',['As paráfrases','O código ERR-4012 e o nome próprio Quíron','Nenhuma','Todas as de termo comum'],1,
  'Os vetores de ERR-4012, ERR-4021 e ERR-4120 são vizinhos; “Quíron” não carrega sentido para o modelo e o trecho genérico de relatórios vence. O artigo 21 até entra, mas em 3º.',
  {titulo:'Literais com vetor',situacao:'Busca lexical desligada.',skill:'onde-falha',setup:{bm25:false},rotulo:'só vetor',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const h=ult(P,8);return `Fora do top-3: ${h.filter(r=>!r.pos).map(r=>'“'+QS.find(x=>x.id===r.q).txt+'”').join(', ')||'nenhuma'}.`},
   erros:['Achar que um modelo de embedding maior resolve literais.','Confiar no score alto do vizinho errado.']}),
 Q('Só BM25. O que acontece com “como trabalhar de casa com segurança”?',['Acha a VPN pela palavra “segurança”','Lista vazia: nenhum termo da pergunta está no corpus','Acha a FAQ','Acha o Art. 2 por “trabalho”'],1,
  'Nenhum termo casa: o trecho fala em “acesso remoto”, “VPN”, “criptografada”. Sem stemmer, nem “trabalhar” × “trabalho” casa. O BM25 não erra por pouco: ele não tem o que ranquear.',
  {titulo:'Paráfrase com lexical',situacao:'Busca vetorial desligada.',skill:'onde-falha',setup:{vetor:false},rotulo:'só BM25',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const h=ult(P,8);return `Recall@3 ${pctS(recall(h))}. Fora: ${h.filter(r=>!r.pos).map(r=>'“'+QS.find(x=>x.id===r.q).txt+'”').join(', ')}.`},
   erros:['Achar que o BM25 entende sinônimos.','Esquecer que o resultado vazio também é uma falha visível (top-k incompleto).']}),
 Q('Troca-se o RRF por 0,5 × cosseno + 0,5 × BM25, sem normalizar. O recall@3…',['Sobe: duas notas somadas','Fica igual ao RRF','Cai: o BM25, com escala maior, decide quase sozinho','Vai a zero'],2,
  'BM25 chega a 5; cosseno fica abaixo de 1. Qualquer armadilha lexical (pedido ao fornecedor, “sistema” na FAQ) passa à frente da paráfrase certa.',
  {titulo:'Escalas diferentes',situacao:'Soma ponderada com scores crus.',skill:'fusao',setup:{fusao:false,normaliza:false},rotulo:'soma crua',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const h=ult(P,8);return `Recall@3 ${pctS(recall(h))}, MRR@3 ${f2(mrr(h))}. Falharam: ${h.filter(r=>!r.pos).map(r=>r.q).join(', ')||'nenhuma'}.`},
   erros:['Achar que pesos iguais significam influência igual.','Corrigir a escala mexendo em α em vez de normalizar.']}),
 Q('RRF com 10 candidatos por busca, em vez de 5. Mais candidatos melhoram o recall?',['Sim, sempre','Não: “quero cancelar o pedido” cai para fora do top-3','Só o MRR muda','Não muda nada'],1,
  'Com 10 candidatos, quase todo trecho aparece na lista vetorial. As armadilhas lexicais (que também estão na lista do BM25) ganham pontos das duas listas e vencem o gabarito, que só aparece em 1º no vetor. Consenso nem sempre é acerto.',
  {titulo:'Mais candidatos, mais ruído',situacao:'RRF com N = 10.',skill:'fusao',setup:{cand:10},antes:{cand:5},rotulo:'N = 10',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const r=ult(P,8).find(x=>x.q==='q4');return r?`“quero cancelar o pedido”: ${r.pos?'gabarito em '+r.pos+'º':'gabarito fora'}; top-3 = ${r.top.map(id=>DOC[id].nome).join(', ')}.`:'—'},
   erros:['Achar que N maior só pode ajudar.','Esquecer que o RRF ignora o quanto cada um ganhou.']}),
 Q('Filtro de vigência desligado. O que aparece?',['Nada muda: as revogadas têm score baixo','Redações revogadas no top-k, às vezes acima da vigente','Erro na consulta','Só o MRR cai'],1,
  'As revogadas são quase idênticas às vigentes, lexical e semanticamente. Sem filtro, elas competem de igual para igual: o LLM pode citar o prazo antigo.',
  {titulo:'Revogadas voltam',situacao:'Sem filtro de metadados.',skill:'filtros',setup:{filtro:0},rotulo:'sem filtro',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>`Consultas com revogada no top-k: ${ult(P,8).filter(r=>r.revog).length} de 8.`,
   erros:['Confiar que o ranking “naturalmente” prefere o texto vigente.']}),
 Q('Filtro depois da fusão, com só 3 candidatos por busca e top-3. O que acontece em “reembolso de despesas”?',['Top-3 completo','Top-3 incompleto: a revogada ocupou vaga e foi descartada','Revogada entregue ao LLM','Lista vazia'],1,
  'Com N = 3, a redação revogada do Art. 12 ocupa uma das poucas vagas. O pós-filtro a remove corretamente, mas não há reserva: sobra menos que k.',
  {titulo:'Pós-filtro curto',situacao:'Filtro depois, N = 3.',skill:'filtros',setup:{filtro:1,cand:3},rotulo:'filtro depois, N = 3',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const r=ult(P,8).find(x=>x.q==='q7');return `Top-k incompleto em ${ult(P,8).filter(x=>x.curto).length} de 8 consultas.`+(r?` “reembolso de despesas”: ${r.top.length} trecho(s).`:'')},
   erros:['Achar que o pós-filtro deixa passar revogadas (ele não deixa; ele esvazia).','Resolver diminuindo o k em vez de buscar mais candidatos ou filtrar antes.']}),
 Q('Só BM25 com b = 0. Quem vence “dividir as férias”?',['O trecho de férias, como sempre','A FAQ longa, que repete “férias” três vezes','Nenhum','A regra revogada de férias'],1,
  'Com b = 0 o tamanho do trecho é ignorado: a FAQ, longa e com tf = 3, soma mais que o trecho curto e específico. Com b = 0,75, a FAQ é penalizada pelo tamanho e o trecho de férias volta a 1º.',
  {titulo:'Sem normalização de tamanho',situacao:'Só BM25, b = 0.',skill:'bm25',setup:{vetor:false,b:0},rotulo:'b = 0',
   ate:P=>(P.c.cons||0)>=8,tempo:16,resultado:P=>{const r=ult(P,8).find(x=>x.q==='q8');return r?`“dividir as férias”: 1º = ${DOC[r.top[0]].nome}; gabarito em ${r.pos||'—'}º.`:'—'},
   erros:['Achar que repetir a palavra sempre indica relevância.','Confundir saturação (k1) com normalização de tamanho (b).']})],

skills:[
 {id:'onde-falha',nome:'Prever onde cada busca falha',curto:'Onde falha',
  main:Q('Só vetor. Qual destas perguntas tem mais chance de sair errada?',['“como trabalhar de casa com segurança”','“erro ERR-4012”','“reembolso de despesas”'],1,'Códigos parecidos viram vetores parecidos.',
   {setup:{bm25:false},rotulo:'só vetor',ate:P=>(P.c.cons||0)>=8,tempo:14,resultado:P=>{const r=ult(P,8).find(x=>x.q==='q1');return r?`ERR-4012: top-3 = ${r.top.map(id=>DOC[id].nome).join(', ')}.`:'—'}}),
  nar:Q('O que um embedding faz com um texto?',['Guarda cada palavra separadamente','Resume o texto inteiro num ponto do espaço; detalhes literais pesam pouco','Indexa os números à parte'],1,'Um vetor por trecho: o sentido geral domina.'),
  devil:Q('“Então é só usar BM25, que acerta códigos.” E a pergunta “trabalhar de casa com segurança”?',['O BM25 acha a VPN','O BM25 não acha nada: nenhum termo em comum','O BM25 acha a FAQ'],1,'Lexical perde paráfrase; cada busca tem sua família de falhas.'),
  explica:'Vetor falha em <b>literais</b>: códigos (ERR-4012 × ERR-4021), números de artigo, nomes próprios e termos raros que o modelo não conhece, siglas. Lexical falha em <b>paráfrase e sinônimo</b> e cai em armadilhas de palavra igual com sentido diferente. Como falham em perguntas diferentes, combinar as duas cobre mais que cada uma.',
  reteste:Q('Base de manuais com nomes de peças tipo “XK-220B” e perguntas do tipo “a máquina faz barulho ao ligar”. Qual busca perde qual pergunta?',['Vetor perde as duas','Vetor perde o código; lexical perde a descrição do sintoma','Lexical perde o código'],1,'Literal para o lexical; descrição livre para o vetor.'),
  tarefa:{texto:'O sistema usa <b>só busca vetorial</b> e perde códigos e nomes. Mantendo o <b>top-k ≤ 3</b> (o prompt não comporta mais), faça as <b>8 perguntas de uma rodada</b> terminarem com o gabarito no top-k, sem revogadas e sem top-k incompleto.',setup:{bm25:false},restricao:c=>c.topk<=3,
   check:P=>todosOk(P,8),dica:'Que tipo de pergunta está falhando? Que busca acerta esse tipo?',ok:'As duas buscas juntas: o lexical segura códigos e nomes, o vetor segura paráfrases.'}},
 {id:'bm25',nome:'BM25 por dentro: IDF, k1 e b',curto:'BM25',
  main:Q('Só BM25, b = 0. Em “dividir as férias”, quem fica em 1º?',['O trecho de férias (curto)','A FAQ longa que repete “férias”','A regra revogada'],1,'Sem normalização de tamanho, tf = 3 num trecho longo vence tf = 1 num curto.',
   {setup:{vetor:false,b:0},rotulo:'b = 0',ate:P=>(P.c.cons||0)>=8,tempo:14,resultado:P=>{const r=ult(P,8).find(x=>x.q==='q8');return r?`1º: ${DOC[r.top[0]].nome}.`:'—'}}),
  nar:Q('Em “erro ERR-4012”, por que <code>err4012</code> pesa mais que <code>erro</code>?',['Porque vem depois','Porque aparece em menos trechos: IDF maior','Porque é mais longo'],1,'IDF = ln(1 + (N − n + 0,5)/(n + 0,5)): n pequeno, IDF grande.'),
  devil:Q('“Então k1 alto é melhor: repetir a palavra mostra relevância.” Procede?',['Procede','Não: k1 alto deixa repetição dominar; trecho que repete termo comum (FAQ, spam de palavra) sobe','Só com b = 0'],1,'k1 controla a saturação; o teto é k1 + 1.'),
  explica:'BM25 soma, por termo: <b>IDF</b> (raro vale mais) × <b>tf·(k1+1)/(tf + k1·(1 − b + b·|D|/avgdl))</b>. <b>k1</b> satura o tf (k1 = 1,2: tf 1 → 1,0; tf 10 → 1,96; teto 2,2). <b>b</b> desconta trechos longos (b = 0 ignora tamanho; b = 1 normaliza tudo). Padrões usuais: k1 = 1,2 e b = 0,75.',
  reteste:Q('Dois trechos com tf = 1 do termo; um tem o dobro do tamanho médio. Com k1 = 1,2 e b = 0,75, a parte do tf do longo vale…',['1,000','0,710','2,200'],1,'1 − 0,75 + 0,75·2 = 1,75 → 2,2/(1 + 1,2·1,75) = 2,2/3,1 = 0,710.'),
  tarefa:{texto:'Só BM25 (a busca vetorial está fora do ar). Faça as 5 perguntas lexicais (<b>código, artigo, nome próprio e as duas de termo comum</b>) terem o gabarito em <b>1º lugar</b> numa rodada completa.',setup:{vetor:false,b:0},restricao:c=>c.bm25&&!c.vetor,
   check:P=>{const h=ult(P,8);return h.length>=8&&h.filter(r=>LEX.includes(r.q)).every(r=>r.pos===1)},dica:'Qual trecho está vencendo uma das perguntas de termo comum? O que ele tem de diferente do gabarito, além da repetição?',ok:'Com a normalização de tamanho, a FAQ longa deixa de vencer só por repetir o termo: o trecho curto e específico volta a 1º.'}},
 {id:'fusao',nome:'Fundir rankings: RRF × soma ponderada',curto:'Fusão',
  main:Q('Soma 0,5/0,5 de scores crus. Por que as paráfrases falham?',['Porque o vetor está desligado','Porque o BM25 tem escala maior e decide quase sozinho','Porque o RRF tem k alto'],1,'Notas em escalas diferentes não se somam direto.',
   {setup:{fusao:false,normaliza:false},rotulo:'soma crua',ate:P=>(P.c.cons||0)>=8,tempo:14,resultado:P=>`Recall@3 ${pctS(recall(ult(P,8)))}.`}),
  nar:Q('No RRF, o que entra na conta de cada trecho?',['O score do BM25 e o cosseno','Só a posição em cada lista: 1/(k + posição)','O tamanho do trecho'],1,'Por isso escala não importa.'),
  devil:Q('“RRF é sempre melhor que soma ponderada.” Procede?',['Procede','Não: com normalização e α calibrado num conjunto de avaliação, a soma pode pôr o certo mais no alto; o RRF ignora margens e recompensa consenso','Só com k = 1'],1,'RRF é o padrão robusto sem calibração, não o ótimo garantido.'),
  explica:'<b>RRF</b>: score = Σ 1/(k + posição), k = 60 no artigo original. Não depende de escala, não precisa calibrar, mas ignora o quanto um trecho venceu e recompensa quem aparece nas duas listas. <b>Soma ponderada</b>: só com scores normalizados por consulta (min-max, z-score) e α calibrado em avaliação; sem normalizar, a busca de escala maior (BM25) manda.',
  reteste:Q('Trecho X: 3º no BM25 e 4º no vetor. Trecho D: 1º só no BM25. Com RRF k = 60, quem fica na frente?',['D, porque é 1º','X: 1/63 + 1/64 = 0,0315 contra 1/61 = 0,0164','Empate'],1,'Consenso soma duas parcelas.'),
  tarefa:{texto:'A fusão está somando scores crus e as paráfrases caíram. Sem mexer nos pesos (<b>α = 0,5</b>) e com as <b>duas buscas ligadas</b>, faça uma rodada inteira passar (gabarito no top-k, sem revogadas, top-k completo).',setup:{fusao:false,normaliza:false},restricao:c=>c.vetor&&c.bm25&&Math.abs(c.alpha-.5)<.01,
   check:P=>todosOk(P,8),dica:'O problema não é o peso, é a unidade de medida de cada busca. Há dois jeitos de tirar a escala da conta.',ok:'Sem escala misturada (posições no RRF ou scores normalizados), nenhuma busca abafa a outra.'}},
 {id:'filtros',nome:'Filtros de metadados: antes × depois',curto:'Filtros',
  main:Q('Filtro depois, 3 candidatos por busca, top-3. O que o contador mostra?',['Revogadas no top-k','Top-k incompleto em algumas consultas','Nada de anormal'],1,'O pós-filtro remove, mas não repõe.',
   {setup:{filtro:1,cand:3},rotulo:'pós-filtro, N = 3',ate:P=>(P.c.cons||0)>=8,tempo:14,resultado:P=>`Top-k incompleto: ${ult(P,8).filter(r=>r.curto).length} de 8.`}),
  nar:Q('Qual a diferença entre filtrar antes e depois?',['Nenhuma','Antes: a busca só vê trechos permitidos. Depois: busca tudo e descarta, podendo sobrar menos que k','Depois é mais seguro'],1,'Pré-filtro restringe o espaço; pós-filtro corta a lista.'),
  devil:Q('“Para permissão por cliente (tenant), pós-filtro com N grande resolve.” Concorda?',['Concordo','Não: N grande diminui o risco de lista curta, mas permissão deve ser garantida na consulta (pré-filtro), não depender de quantos candidatos sobraram','Só se k = 1'],1,'Vigência pode tolerar pós-filtro com margem; isolamento de dados não.'),
  explica:'<b>Pré-filtro</b>: a condição entra na busca; a lista vem cheia de itens permitidos (exige suporte eficiente do índice). <b>Pós-filtro</b>: simples, mas se os N candidatos tinham muitos itens filtrados, sobra menos que k; a mitigação é buscar mais candidatos. No pgvector com HNSW, um <code>WHERE</code> é aplicado depois da varredura do índice: com filtro seletivo, volta menos que o <code>LIMIT</code>. Permissão: sempre na consulta.',
  reteste:Q('Filtro de idioma que deixa passar 5% do corpus, aplicado depois de buscar 20 candidatos. Risco?',['Nenhum','Na média, só 1 dos 20 passa: top-k quase vazio','Revogadas no top-k'],1,'Filtro seletivo + pós-filtro = lista curta.'),
  tarefa:{texto:'O filtro de vigência está sendo aplicado <b>depois</b> da fusão, com poucos candidatos. Mantendo o <b>top-k ≥ 3</b> e algum filtro ligado, faça uma rodada inteira passar (gabarito no top-k, sem revogadas, <b>top-k completo</b>).',setup:{filtro:1,cand:3},restricao:c=>c.filtro>0&&c.topk>=3,
   check:P=>todosOk(P,8),dica:'O filtro está certo no que remove. O problema é o que sobra depois dele.',ok:'Filtrando antes (ou com reserva de candidatos), o top-k vem cheio de trechos vigentes.'}},
 {id:'avaliar',nome:'Medir com recall@k e MRR',curto:'Avaliar',
  main:Q('Top-1 com RRF. O recall@1 fica…',['100%','Bem abaixo: o RRF põe vários gabaritos em 2º ou 3º','Igual ao recall@3'],1,'Recall@k depende do k; MRR mostra onde o certo estava.',
   {setup:{topk:1},rotulo:'top-1',ate:P=>(P.c.cons||0)>=8,tempo:14,resultado:P=>`Recall@1 ${pctS(recall(ult(P,8)))}.`}),
  nar:Q('Uma pergunta teve o gabarito em 3º lugar no top-3. Quanto ela soma no recall@3 e no MRR@3?',['1 e 1','1 e 1/3','0 e 0'],1,'Entrou (recall) mas em 3º (1/3).'),
  devil:Q('“Recall@5 deu 100%, a recuperação está ótima.” Concorda?',['Concordo','Não necessariamente: se o prompt só cabe 2 trechos, ou se o certo vem em 5º atrás de ruído, o LLM pode errar; olhe MRR e recall no k que você usa de fato','Só se o MRR for 0'],1,'Meça no k real e por tipo de pergunta.'),
  explica:'<b>Recall@k</b>: fração de perguntas com o trecho relevante no top-k (com um relevante por pergunta, é taxa de acerto). <b>MRR@k</b>: média de 1/posição do primeiro relevante, 0 se ficou fora. Avalie no k que vai para o prompt, separe por tipo de pergunta e não calibre no mesmo conjunto que usa para provar o ganho.',
  reteste:Q('Três perguntas: gabarito em 1º, 2º e fora do top-3. MRR@3?',['(1 + 0,5 + 0) / 3 = 0,5','(1 + 2) / 3','0,33'],0,'Fora do top-k soma 0.'),
  tarefa:{texto:'O orçamento de contexto só cabe <b>2 trechos</b> (top-k ≤ 2), com as duas buscas ligadas. Hoje, com top-1 e RRF, várias perguntas ficam de fora. Faça <b>recall@k = 100%</b> numa rodada inteira (sem revogadas).',setup:{topk:1},restricao:c=>c.topk<=2&&c.vetor&&c.bm25,
   check:P=>todosOk(P,8),dica:'Olhe o MRR de cada fusão no Lab livre: qual delas põe os gabaritos mais no alto? Com k pequeno, a posição é tudo.',ok:'Com k pequeno, a fusão que melhor ordena o topo vence. Aqui, a soma normalizada calibrada põe todos em 1º ou 2º. Em produção, calibre α num conjunto e confirme em outro: 8 perguntas são pouco.'}}],

diagnostico:[
 Q('Qual pergunta a busca só vetorial tende a errar?',['“não consigo entrar no sistema”','“erro ERR-4012”','“posso dividir as férias?”','Não sei'],1,'',{skill:'onde-falha'}),
 Q('No BM25, o que o parâmetro b controla?',['A raridade do termo','A normalização pelo tamanho do trecho','A saturação da repetição','Não sei'],1,'',{skill:'bm25'}),
 Q('Por que somar BM25 cru com cosseno é arriscado?',['Porque cosseno é negativo','Porque as escalas são diferentes e a maior domina','Porque BM25 é lento','Não sei'],1,'',{skill:'fusao'}),
 Q('Filtrar depois da fusão, com poucos candidatos, pode causar…',['Revogadas no top-k','Top-k com menos itens que k','Erro de SQL','Não sei'],1,'',{skill:'filtros'}),
 Q('MRR@k mede…',['Se o trecho certo entrou no top-k','A posição média (recíproca) do primeiro trecho certo','A latência','Não sei'],1,'',{skill:'avaliar'})],

final:{pergunta:Q('Palco: só BM25, sem filtro de vigência e fusão por soma crua configurada. Qual o conjunto mínimo de mudanças para recall@3 de 100% sem revogadas?',['Só ligar o vetor','Ligar o vetor, tirar a escala da fusão (RRF ou normalizar) e filtrar vigência antes','Só ligar o filtro','Aumentar k1'],1,'Ligar o vetor sozinho com soma crua mantém o BM25 mandando; sem filtro, as revogadas entram; sem vetor, as paráfrases somem. São três falhas diferentes.',
  {setup:{vetor:false,filtro:0,fusao:false,normaliza:false},rotulo:'só BM25, sem filtro',tempo:6}),
 tarefa:{texto:'Partindo de <b>só BM25, sem filtro e com soma crua</b>: com <b>top-k ≤ 3</b> e sem mexer em <b>α</b>, faça uma rodada inteira passar (gabarito no top-k, sem revogadas, top-k completo) <b>e</b> o <b>MRR@k ≥ 0,70</b>.',
  setup:{vetor:false,filtro:0,fusao:false,normaliza:false},restricao:c=>c.topk<=3&&Math.abs(c.alpha-.5)<.01,
  check:P=>todosOk(P,8)&&mrr(ult(P,8))>=.7-1e-9,
  dica:'Três problemas independentes: uma família de perguntas sem busca que a acerte, uma fusão que mistura escalas e um filtro que não existe (ou que corta demais). Confira o MRR no fim.',
  ok:'Duas buscas complementares, fusão sem escala misturada e filtro antes da busca: o trecho vigente certo chega ao prompt e alto o suficiente.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico.',itens:[
  ['Case 1 · O chatbot que não achava o erro','<p><b>Contexto.</b> Suporte interno com RAG só vetorial. <b>Sintoma.</b> Usuários colavam o código do erro e recebiam o procedimento de outro erro, com tom confiante. <b>Investigação.</b> O conjunto de avaliação separado por tipo mostrou recall alto em paráfrases e baixo em códigos. <b>Correção.</b> Índice lexical com o código normalizado na ingestão e na consulta, fusão por RRF. <b>Aprendizado.</b> Média geral esconde a família que falha.</p>'],
  ['Case 2 · A híbrida que era só BM25','<p><b>Contexto.</b> Um time somou BM25 e cosseno “com pesos iguais”. <b>Sintoma.</b> Nenhuma melhora em paráfrases. <b>Investigação.</b> O ranking final era idêntico ao do BM25 em quase todas as consultas. <b>Correção.</b> Normalização por consulta e α calibrado num conjunto de ajuste, conferido num conjunto de teste. <b>Aprendizado.</b> Compare a fusão com cada busca isolada.</p>'],
  ['Case 3 · Pós-filtro de tenant','<p><b>Contexto.</b> Busca multi-tenant filtrava o cliente depois do top-50. <b>Sintoma.</b> Clientes pequenos recebiam listas vazias; alguém propôs “tirar o filtro e confiar no ranking”. <b>Decisão.</b> Filtro de tenant na própria consulta, nas duas buscas. <b>Aprendizado.</b> Permissão não é ajuste de relevância.</p>']]}]},
 {tipo:'grupo',titulo:'Onde isso vive na prática',blocos:[
  {tipo:'tabela',head:['Plataforma','Lexical','Vetorial','Fusão'],rows:[
   ['Postgres + pgvector','Busca textual nativa (<code>tsvector</code>, <code>tsquery</code>, índice GIN). <code>ts_rank</code> não é BM25 (não usa estatística do corpus). Há extensões de terceiros com BM25: avalie maturidade antes.','pgvector (HNSW, IVFFlat). <code>WHERE</code> com índice aproximado filtra depois da varredura.','Em SQL, com duas CTEs e RRF (veja Passos). Atenção: <code>plainto_tsquery</code> e <code>websearch_to_tsquery</code> ligam os termos com E (&amp;): pergunta longa pode não casar com nada.'],
   ['Elasticsearch / OpenSearch','BM25 é a similaridade padrão dos campos de texto (k1 e b configuráveis; padrões 1,2 e 0,75). Analisadores por campo.','Campos de vetor e busca kNN.','Ambos têm formas nativas de busca híbrida (RRF; combinação com normalização de scores). Nomes, sintaxe e licença mudam por versão: confira a documentação da sua.']],nota:'O comportamento do Postgres (parser, stemmer, tsquery com E, RRF em SQL) foi conferido no Postgres 16 rodando as consultas mostradas, com um operador de distância de teste no lugar do pgvector. Os demais itens descrevem capacidades gerais: confira nomes e sintaxe na documentação da sua versão. Não há números de desempenho aqui.'}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Por que RRF usa posição e não score?',partes:[['Resposta.','Porque scores de buscas diferentes não estão na mesma escala (BM25 sem teto, cosseno em faixa estreita, ambos variando por consulta). Posição é comparável sem calibração.'],['Armadilha.','Dizer que o RRF é sempre melhor: ele ignora margens e premia consenso, e uma soma normalizada e calibrada pode ganhar.','mid']]},
   {q:'Como você mostraria que a híbrida vale o custo de manter dois índices?',partes:[['Resposta.','Conjunto de perguntas rotuladas, separado por tipo, recall@k e MRR@k no k real, comparando só vetor, só lexical e híbrida; calibração num conjunto e confirmação em outro.']]},
   {q:'Por que k1 e b existem no BM25?',partes:[['Resposta.','k1 satura a contribuição da repetição (tf) com teto k1 + 1; b desconta trechos longos, que acumulam termos por acaso. Sem eles, documentos longos e repetitivos dominariam.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: calcule o BM25 de uma pergunta minha num corpus de 3 trechos, termo a termo.','Falhas: liste as perguntas do meu domínio que a busca vetorial vai errar e por quê.','Arquiteto: desenhe a consulta híbrida com filtro de tenant no Postgres e o conjunto de avaliação.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Índice invertido · tf · IDF · embedding · cosseno'],['Dependentes','BM25 (k1, b) · analisador e stemmer · RRF · normalização de scores · pré e pós-filtro'],['Avançados','Calibração de α · conjuntos de ajuste e teste · reranker · híbrida com filtro de permissão'],['Labs relacionados','Embeddings (antes) · RAG ponta a ponta (antes) · Evals (avaliação com mais rigor)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['tf','Frequência do termo no trecho.'],['IDF','Peso da raridade do termo no corpus.'],['avgdl','Tamanho médio dos trechos.'],['RRF','Fusão por posição recíproca.'],['Pré-filtro','Filtro aplicado dentro da busca.'],['Pós-filtro','Filtro aplicado depois do ranking.'],['Recall@k','Fração de perguntas com o relevante no top-k.'],['MRR@k','Média de 1/posição do primeiro relevante.']]},
 {tipo:'lista',titulo:'Referências',itens:['Robertson e Zaragoza, “The Probabilistic Relevance Framework: BM25 and Beyond” (2009)','Cormack, Clarke e Büttcher, “Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods” (SIGIR 2009)','<a href="https://www.postgresql.org/docs/current/textsearch-controls.html">PostgreSQL — Controlling Text Search</a> (ranking, <code>ts_debug</code>, consultado em dez/2026)','<a href="https://github.com/pgvector/pgvector">pgvector — README</a> (índices e filtragem)','Documentação de similaridade do Elasticsearch / OpenSearch (BM25, k1 e b)']}]
};

/* ---------- Lab livre: a conta do BM25 e da fusão para uma pergunta ---------- */
window.TEMA.labExtra=function(box,{palco,el,H}){
 let qi=0,prev='';const out=el('div',{class:'stack'});
 const tbl=(head,rows)=>el('div',{style:'overflow-x:auto'},el('table',{class:'stack-t'},el('thead',null,el('tr',null,head.map(h=>el('th',{html:h})))),el('tbody',null,rows.map(r=>el('tr',null,r.map((c,i)=>el('td',{'data-l':head[i],html:String(c)})))))));
 const bts=el('div',{class:'row',style:'flex-wrap:wrap;gap:6px'});
 QS.forEach((q,i)=>{const b=el('button',{class:'seg'+(i===0?' on':''),on:{click:()=>{qi=i;bts.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');prev='';draw()}}},q.id);bts.append(b)});
 const draw=()=>{const c=palco.cfg,key=qi+'|'+JSON.stringify(c);if(key===prev)return;prev=key;const q=QS[qi];
  const r=busca(c,q);const termos=[...new Set(q.t)];
  const nodes=[H('p',null,`<b>${q.id}</b> “${q.txt}” (${q.tipo}) → termos: ${termos.map(t=>'<code>'+t+'</code>').join(' ')} · gabarito: <b>${DOC[q.gold].nome}</b>`)];
  nodes.push(H('p','kicker','IDF de cada termo (N = '+NDOC+' trechos no índice, avgdl = '+f2(AVG)+')'),
   tbl(['Termo','n (trechos com o termo)','IDF'],termos.map(t=>[t,nDocs(t),f3(idf(t))])));
  const cand=[...new Set([...r.rb.slice(0,3),q.gold])].filter(id=>DOC[id].t.some(x=>termos.includes(x)));
  if(c.bm25&&cand.length){nodes.push(H('p','kicker',`BM25 termo a termo (k1 = ${String(c.k1).replace('.',',')}, b = ${String(c.b).replace('.',',')})`),
   tbl(['Trecho','|D|','Termo: tf → parcela','Total'],cand.map(id=>{const d=DOC[id];return [d.nome+(id===q.gold?' ★':'')+(d.vig?'':' ⚠'),d.t.length,termos.map(t=>{const tf=d.t.filter(x=>x===t).length;return tf?t+': '+tf+' → '+f3(termo(t,d,c.k1,c.b)):''}).filter(Boolean).join('<br>'),f3(termos.reduce((a,t)=>a+termo(t,d,c.k1,c.b),0))]})))}
  else if(c.bm25)nodes.push(H('p','muted','Nenhum trecho contém os termos da pergunta: a lista do BM25 fica vazia.'));
  else nodes.push(H('p','muted','BM25 desligado.'));
  const ids=[...new Set([...r.rb,...r.rv])];
  const rows=ids.map(id=>{const bi=r.rb.indexOf(id)+1,vi=r.rv.indexOf(id)+1;return {id,bi,vi,f:r.F[id]}}).sort((a,b)=>(b.f||0)-(a.f||0));
  const fus=c.vetor&&c.bm25?(c.fusao?'RRF: 1/('+c.krrf+' + pos)':'soma '+(c.normaliza?'normalizada':'crua')):'uma busca só';
  nodes.push(H('p','kicker',`Candidatos (N = ${c.cand} por busca) e fusão: ${fus}`),
   tbl(['Trecho','BM25 (pos · score)','Vetor (pos · cos)','Final'],rows.map(x=>[DOC[x.id].nome+(x.id===q.gold?' ★':'')+(DOC[x.id].vig?'':' ⚠'),x.bi?x.bi+'º · '+f2(r.B[x.id]):'—',x.vi?x.vi+'º · '+f2(r.V[x.id]):'—',x.f!=null?(c.vetor&&c.bm25&&c.fusao?x.f.toFixed(4).replace('.',','):f3(x.f)):'—'])));
  nodes.push(H('p',null,`Top-${c.topk}${c.filtro===1?' (depois do filtro)':''}: ${r.top.map(id=>DOC[id].nome+(DOC[id].vig?'':' ⚠')).join(', ')||'vazio'} → ${r.pos?'gabarito em <b>'+r.pos+'º</b>':'<b>gabarito fora</b>'}${r.revog?', <b>revogada entregue</b>':''}${r.curto?', <b>incompleto</b>':''}.`));
  out.replaceChildren(...nodes)};
 box.append(H('h3',null,'Bancada: a conta de uma pergunta'),H('p','muted','BM25 calculado com a fórmula do lab sobre o corpus fictício; cossenos ilustrativos. ★ gabarito · ⚠ revogado. Muda junto com os controles do palco.'),bts,out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
