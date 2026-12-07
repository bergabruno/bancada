/* Tema: Bancos vetoriais (pgvector e alternativas). Simulação didática e determinística: recall, latência, memória e tempo de build são ilustrativos, calculados por fórmulas simples; nada é benchmark. O motor não muda. */
(function(){
const NV=[1e4,1e6,1e7,1e8];
const SEL=[1,.1,.01];
const NOS=[1,2,4,8];
const RAM=48,MAXSCAN=20000;
const listsDe=n=>n<=1e6?Math.max(10,Math.round(n/1000)):Math.round(Math.sqrt(n));
function sim(c){
 const nos=NOS[c.onde],ded=c.onde>0,N=NV[c.nI],Ns=N/nos,sel=SEL[c.filtro],dim=c.mod===3?1024:768;
 const r={nos,ded,N,Ns,dim,sel,erro:false,ret:10,rec:1,lat:0,gb:0,cabe:true,build:0,lists:0,vis:0,cand:0,modo:''};
 if(c.idx===1){r.gb=Ns*(dim*4+c.m*2*8+40)/1e9;r.build=N/1e6*8*(c.efc/64)*Math.sqrt(c.m/16)*dim/768/nos}
 else if(c.idx===2){r.lists=listsDe(Ns);r.gb=(Ns*(dim*4+16)+r.lists*dim*4)/1e9;r.build=N/1e6*1.5*dim/768/nos}
 r.cabe=r.gb<=RAM;
 if(c.mod===1){r.erro=true;r.ret=0;r.rec=0;r.lat=1;r.modo='erro';return r}
 const fm=c.norm?1:[1,.8,.6][c.op],qual=c.mod===2?.03:1,d=Math.log10(Ns);
 let rec=1,lat=0,ret=10;
 if(c.idx===0){lat=2+Ns*sel*dim/1e6;r.modo=sel<1?'btree':'seq'}
 else if(c.idx===1){const sm=Math.sqrt(c.m/16);const eff=c.ef*sm*Math.pow(c.efc/64,.25);rec=1-.6*Math.exp(-eff/(2.5*d));
  let vis=c.ef;
  if(sel<1){if(ded){vis=c.ef*1.2}else if(c.iter){vis=Math.min(MAXSCAN,Math.max(c.ef,10/sel));ret=Math.min(10,Math.floor(vis*sel+1e-9))}else ret=Math.min(10,Math.floor(c.ef*sel+1e-9))}
  r.vis=vis;lat=1+vis*sm*d*dim/768*.05;r.modo='hnsw'}
 else{const L=r.lists;rec=c.probes>=L?1:1-.7*Math.exp(-2.64*c.probes/Math.sqrt(L));let cand=Math.min(Ns,Ns/L*c.probes);
  if(!c.treino){rec=Math.min(rec,.35);cand=Math.max(cand,Ns*.3)}
  if(sel<1&&!ded){if(c.iter)cand=Math.min(Ns,Math.max(cand,10/sel));ret=Math.min(10,Math.floor(cand*sel+1e-9))}
  r.cand=cand;lat=1+(L+cand)*dim/1e6;r.modo='ivf'}
 if(!r.cabe)lat*=30;
 if(ded)lat+=3+(c.revalida?2:0);
 r.ret=ret;r.rec=ret/10*rec*fm*qual;r.lat=lat;return r}
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const NVL=['10 mil','1 milhão','10 milhões','100 milhões'],NVC=['10 mil','1 mi','10 mi','100 mi'];
const SELL=['sem filtro','categoria (10% das linhas)','loja (1% das linhas)'],SELC=['sem filtro','categ. 10%','loja 1%'];
const OPS=['<=>','<->','<#>'],OPN=['cosseno','L2 (euclidiana)','produto interno'],OPC=['vector_cosine_ops','vector_l2_ops','vector_ip_ops'];
const IDX=['exata (sem índice vetorial)','HNSW','IVFFlat'];
const ONDE=['Postgres (1 servidor)','dedicado · 2 nós','dedicado · 4 nós','dedicado · 8 nós'];
const MOD=['A nas duas pontas (768)','consulta em B (1024), base em A (768)','consulta em C (768), base em A (768)','migrado para B (1024)','migrado para C (768)'];
const MODC=['A · 768d','B 1024 × A 768','C × A (768)','B · 1024d','C · 768d'];
const f1=v=>v.toFixed(1).replace('.',',');
const pct=v=>Math.round(v*100)+'%';
const kfmt=n=>n>=1e6?f1(n/1e6).replace(',0','')+' mi':n>=1e3?f1(n/1e3).replace(',0','')+'k':String(n);
const msf=v=>v>=1000?f1(v/1000)+' s':Math.round(v)+' ms';
const KEYS=['nI','idx','m','efc','ef','probes','treino','filtro','iter','op','norm','mod','onde','revalida'];
const chave=c=>KEYS.map(k=>String(c[k])).join('|');
const LQ=[0,.1,-.05,.05,-.1,0];

/* métricas da última passada completa (6 consultas) com a configuração atual */
function passada(P){const h=P.s.hist||[],k=chave(P.cfg),u=h.slice(-6);
 if(u.length<6||u.some(x=>x.key!==k))return null;
 const m=f=>u.reduce((s,x)=>s+f(x),0)/6;
 return {rec:m(x=>x.rec),ret:m(x=>x.ret),lat:m(x=>x.lat),latMax:Math.max(...u.map(x=>x.lat)),erros:u.filter(x=>x.erro).length,velhos:u.filter(x=>x.velho).length,cabe:sim(P.cfg).cabe}}
const medindo=P=>{const h=P.s.hist||[],k=chave(P.cfg);let n=0;for(let i=h.length-1;i>=0&&n<6&&h[i].key===k;i--)n++;return n};
const cnt=(P,f)=>{const m=passada(P);return m?f(m):'… '+medindo(P)+'/6'};

function consulta(P){const c=P.cfg,s=P.s,q=s.i%6;s.i++;const r=sim(c),key=chave(c);
 const velho=r.ded&&!c.revalida&&!r.erro&&q===2;
 const lat=r.lat*(1+LQ[q]);
 const tone=r.erro||velho?'fail':r.rec>=.9&&r.ret===10?'ok':r.rec>=.5?'mid':'fail';
 const fim=()=>{s.ult={r,velho,lat,tone};s.hist.push({key,rec:r.rec,ret:r.ret,lat,erro:r.erro,velho});if(s.hist.length>30)s.hist.shift();
  P.count('cons');if(r.erro||velho)P.count('falhas');P.win('cons',tone);P.log('consulta',{q,rec:+r.rec.toFixed(3),ret:r.ret,lat:Math.round(lat),erro:r.erro,velho})};
 const idxTone=r.cabe?'ok':'mid';
 const fecha=()=>P.send('filt','topk',tone,fim);
 P.send('cons','emb','ok',()=>{
  if(r.erro){P.send('emb','plan','fail',fim);return}
  if(r.ded){P.send('emb','ded',idxTone,()=>{const seg=()=>P.send('ded','filt',velho?'fail':'ok',fecha);
    if(c.revalida)P.send('ded','tab','mid',()=>P.send('tab','ded','ok',seg),{ring:true});else seg()});return}
  const alvo=['exata','hnsw','ivf'][c.idx];
  P.send('emb','plan','ok',()=>P.send('plan',alvo,'ok',()=>P.send(alvo,'filt',r.ret<10?'mid':idxTone,fecha)))})}

const palco={
 nodes:[
  {id:'cons',label:'Consulta',x:.1,y:.16},{id:'emb',label:'Embedder',x:.36,y:.16},{id:'plan',label:'Planner',x:.62,y:.16},{id:'tab',label:'Tabela',x:.88,y:.16},
  {id:'exata',label:'Exata',x:.1,y:.5},{id:'hnsw',label:'HNSW',x:.36,y:.5},{id:'ivf',label:'IVFFlat',x:.62,y:.5},{id:'ded',label:'Dedicado',x:.88,y:.5},
  {id:'topk',label:'Top-10',x:.1,y:.84},{id:'filt',label:'WHERE',x:.36,y:.84}],
 edges:[{from:'cons',to:'emb'},{from:'emb',to:'plan',show:c=>c.onde===0},{from:'emb',to:'ded',show:c=>c.onde>0},
  {from:'plan',to:'exata',show:c=>c.onde===0},{from:'plan',to:'hnsw',show:c=>c.onde===0},{from:'plan',to:'ivf',show:c=>c.onde===0},
  {from:'tab',to:'ded',dash:true,show:c=>c.onde>0},
  {from:'exata',to:'filt'},{from:'hnsw',to:'filt'},{from:'ivf',to:'filt'},{from:'ded',to:'filt',show:c=>c.onde>0},{from:'filt',to:'topk'}],
 defaults:{nI:1,idx:1,m:16,efc:64,ef:40,probes:1,treino:true,filtro:0,iter:false,op:0,norm:true,mod:0,onde:0,revalida:false},
 controls:[
  {type:'range',key:'nI',label:'Vetores na tabela',min:0,max:3,fmt:v=>NVL[v]},
  {type:'range',key:'idx',label:'Busca',min:0,max:2,fmt:v=>IDX[v]},
  {type:'range',key:'m',label:'HNSW m (vizinhos por nó)',min:4,max:48,step:4},
  {type:'range',key:'efc',label:'HNSW ef_construction',min:32,max:256,step:32},
  {type:'range',key:'ef',label:'HNSW ef_search',min:10,max:400,step:10},
  {type:'range',key:'probes',label:'IVFFlat probes',min:1,max:100},
  {type:'toggle',key:'treino',label:'IVFFlat criado',onTxt:'depois de carregar os dados',offTxt:'com a tabela vazia'},
  {type:'range',key:'filtro',label:'Filtro WHERE',min:0,max:2,fmt:v=>SELL[v]},
  {type:'toggle',key:'iter',label:'Busca iterativa (pgvector 0.8+)'},
  {type:'range',key:'op',label:'Distância (operador + opclass)',min:0,max:2,fmt:v=>OPS[v]+' '+OPN[v]},
  {type:'toggle',key:'norm',label:'Vetores',onTxt:'normalizados (norma 1)',offTxt:'sem normalizar'},
  {type:'range',key:'mod',label:'Modelo de embedding',min:0,max:4,fmt:v=>MOD[v]},
  {type:'range',key:'onde',label:'Onde ficam os vetores',min:0,max:3,fmt:v=>ONDE[v]},
  {type:'toggle',key:'revalida',label:'Revalidar IDs no Postgres (dedicado)'}],
 presets:[
  {label:'Exata em 10 milhões',cfg:{nI:2,idx:0}},
  {label:'HNSW econômico demais',cfg:{nI:2,idx:1,m:4,ef:10}},
  {label:'IVFFlat com probes = 1',cfg:{idx:2,probes:1}},
  {label:'Filtro por loja (1%)',cfg:{filtro:2}},
  {label:'Modelo trocado sem reindexar',cfg:{mod:2}},
  {label:'100 milhões num servidor',cfg:{nI:3}}],
 counters:[
  {key:'cons',label:'Consultas'},
  {key:'recC',label:'Recall@10',get:P=>cnt(P,m=>pct(m.rec)),dep:['cons']},
  {key:'latC',label:'Latência média',get:P=>cnt(P,m=>msf(m.lat)),dep:['cons']},
  {key:'retC',label:'Itens devolvidos',get:P=>cnt(P,m=>f1(m.ret).replace(',0','')+' de 10'),dep:['cons']},
  {key:'memC',label:'Índice / RAM',get:P=>{const r=sim(P.cfg);return P.cfg.idx===0?'sem índice':f1(r.gb)+' de 48 GB'+(r.nos>1?'/nó':'')},dep:['cons']},
  {key:'falhas',label:'Erros e itens velhos',tone:'fail'}],
 windows:[{key:'cons',label:'Últimas consultas',size:6}],
 legend:[['ok','top-10 completo, recall ≥ 90%'],['mid','recall menor · poucos itens · índice fora da RAM'],['fail','erro, item apagado ou resultado sem sentido'],['mute','caminho não usado']],
 configNome:'busca.sql (simulação, números ilustrativos)',
 init(){return {i:0,hist:[],ult:null}},
 tick(P){P.every('q',1.2,()=>consulta(P));if(P.cfg.onde>0)P.every('sync',3,()=>P.send('tab','ded','mid'))},
 paint(P){const c=P.cfg,r=sim(c),u=P.s.ult,m=passada(P);
  P.node('cons',{st:'on',sub:SELC[c.filtro]});
  P.node('emb',{st:c.mod===1||c.mod===2?'alert':'on',sub:MODC[c.mod]});
  P.node('tab',{st:c.mod===3||c.mod===4?'mid':'on',sub:NVC[c.nI]+' · '+r.dim+'d'});
  const pg=c.onde===0;
  P.node('plan',{st:!pg?'off':r.erro?'alert':'on',sub:!pg?'não usado':r.erro?'erro de dim.':c.idx===0?(c.filtro?'B-tree + exata':'seq scan'):c.idx===1?'usa HNSW':'usa IVFFlat'});
  P.node('exata',{st:!pg||c.idx!==0?'off':r.lat>500?'alert':'on',sub:!pg||c.idx!==0?'não usada':'compara '+kfmt(Math.round(r.Ns*r.sel))});
  P.node('hnsw',{st:!pg||c.idx!==1?'off':!r.cabe?'alert':r.rec<.9?'mid':'on',sub:!pg||c.idx!==1?'não usado':!r.cabe?'não cabe RAM':'ef '+c.ef+' · m '+c.m});
  P.node('ivf',{st:!pg||c.idx!==2?'off':!r.cabe||!c.treino?'alert':r.rec<.9?'mid':'on',sub:!pg||c.idx!==2?'não usado':!c.treino?'sem treino':'L '+kfmt(r.lists)+' · p '+c.probes});
  P.node('ded',{st:pg?'off':!r.cabe?'alert':'on',sub:pg?'desligado':!r.cabe?'não cabe RAM':r.nos+' nós · '+['exata','HNSW','IVF'][c.idx]});
  P.node('filt',{st:c.filtro===0?'idle':r.ret<10?'alert':'on',sub:c.filtro===0?'sem filtro':(u?u.r.ret:r.ret)+' de 10 após'});
  P.node('topk',{st:!u?'idle':u.tone==='ok'?'on':u.tone==='mid'?'mid':'alert',sub:!u?'—':u.r.erro?'erro':u.velho?'item apagado':'recall '+pct(u.r.rec)})},
 configText(c){const r=sim(c),col=c.mod===3?'embedding_b':c.mod===4?'embedding_c':'embedding',ops=OPC[c.op],L=[];
  L.push('-- simulação · recall, latência, memória e build ilustrativos','-- produtos: '+NVL[c.nI]+' de linhas, '+col+' vector('+r.dim+')');
  if(c.mod===1)L.push('-- consulta gerada pelo modelo B (1024 dims) contra coluna de 768: o pgvector recusa (dimensões diferentes)');
  if(c.mod===2)L.push('-- consulta gerada pelo modelo C contra vetores do modelo A: mesma dimensão, nenhum erro, ranking sem sentido');
  if(c.mod>=3)L.push('-- migração: coluna nova, todos os vetores recalculados, índice novo; o antigo será removido');
  if(!c.norm)L.push('-- vetores gravados SEM normalizar (norma varia por item)');
  if(c.onde>0){L.push('-- vetores replicados num banco vetorial dedicado ('+r.nos+' nós; cópia assíncrona a partir do Postgres)');
   L.push('-- índice '+['exato (força bruta)','HNSW','IVF'][c.idx]+' em cada nó; filtro aplicado durante a busca (genérico)');
   if(c.revalida)L.push('-- depois: SELECT id FROM produtos WHERE id = ANY($ids)  -- descarta IDs já apagados')}
  else{
   if(c.idx===1)L.push('CREATE INDEX ON produtos USING hnsw ('+col+' '+ops+')','  WITH (m = '+c.m+', ef_construction = '+c.efc+');   -- build ~'+Math.round(r.build)+' min, '+f1(r.gb)+' GB','SET hnsw.ef_search = '+c.ef+';');
   if(c.idx===2){L.push('CREATE INDEX ON produtos USING ivfflat ('+col+' '+ops+')','  WITH (lists = '+r.lists+');   -- '+(c.treino?'criado com dados: centróides representam a tabela':'criado com a tabela VAZIA: centróides não representam os dados'),'SET ivfflat.probes = '+c.probes+';')}
   if(c.idx===0)L.push(c.filtro?'-- sem índice vetorial no plano: B-tree no filtro + distância exata nas linhas filtradas':'-- sem índice vetorial: seq scan comparando com todas as linhas');
   if(c.iter&&c.idx===1)L.push('SET hnsw.iterative_scan = relaxed_order;');
   if(c.iter&&c.idx===2)L.push('SET ivfflat.iterative_scan = relaxed_order;')}
  L.push('SELECT id FROM produtos');
  if(c.filtro)L.push(c.filtro===1?'WHERE categoria_id = 7':'WHERE loja_id = 42');
  L.push('ORDER BY '+col+' '+OPS[c.op]+' $1   -- $1 = vetor da consulta ('+(c.mod===1?1024:r.dim)+' dims)','LIMIT 10;');
  return L.join('\n')},
 leitura(P){const c=P.cfg,u=P.s.ult,m=passada(P),r=sim(c),t=[];if(!u)return 'Aguardando a primeira consulta…';
  if(r.erro)return 'A consulta tem 1024 dimensões e a coluna, 768: <b>erro de dimensão em toda consulta</b>. É o caso barulhento da troca de modelo; o silencioso é o de mesma dimensão.';
  if(c.mod===2)t.push('Consulta do modelo C contra vetores do modelo A: <b>nenhum erro</b>, latência normal, e o top-10 é praticamente aleatório (recall ~3%).');
  if(c.onde>0)t.push(`Banco dedicado com ${r.nos} nós: ${f1(r.gb)} GB de índice por nó${r.cabe?'':' (<b>não cabe nos 48 GB de cache</b>)'}. Rede e fusão dos nós somam alguns ms.${c.revalida?' Os IDs voltam ao Postgres para descartar itens apagados.':' Sem revalidar, a cópia atrasada devolve item já apagado em 1 de cada 6 consultas.'}`);
  else if(c.idx===0)t.push(c.filtro?`Sem índice vetorial: o B-tree acha as ${kfmt(Math.round(r.Ns*r.sel))} linhas do filtro e a distância é calculada em todas. Recall 100% por definição.`:`Busca exata: compara com ${NVL[c.nI]} de vetores. Recall 100%, latência proporcional ao tamanho.`);
  else if(c.idx===1)t.push(`HNSW com m = ${c.m}, ef_construction = ${c.efc}, ef_search = ${c.ef}: recall estimado ${pct(r.rec/(r.ret/10||1))} entre os devolvidos.`+(c.filtro&&!c.iter?` O filtro é aplicado <b>depois</b> dos ${c.ef} candidatos: sobram ~${r.ret}.`:c.filtro&&c.iter?` Busca iterativa: o índice continuou até achar 10 que passam no filtro (visitou ~${Math.round(r.vis)}).`:''));
  else t.push(`IVFFlat com ${r.lists} listas e probes = ${c.probes}: compara ~${kfmt(Math.round(r.cand))} vetores.`+(c.treino?'':' <b>Índice criado com a tabela vazia</b>: os centróides não representam os dados.'));
  if(c.idx>0&&!r.cabe)t.push('<b>O índice não cabe na memória</b>: cada salto no grafo ou lista vira leitura de disco (latência ×30 na simulação).');
  if(!c.norm&&c.op!==0)t.push(`Vetores sem normalizar com ${OPN[c.op]}: o tamanho do vetor interfere e o ranking diverge do cosseno para o qual o modelo foi treinado.`);
  t.push(m?`Passada: recall@10 ${pct(m.rec)}, ${f1(m.ret).replace(',0','')} de 10 itens, latência média ${msf(m.lat)} (ilustrativa), ${m.erros+m.velhos} falha(s).`:`Medindo a configuração atual: ${medindo(P)}/6 consultas.`);
  return t.join(' ')}
};
/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]||undefined},f[i]||{}));

const SQL_BASE=`CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE itens (
  id           bigserial PRIMARY KEY,
  categoria_id int,
  embedding    vector(3)          -- dimensão fixa: a do modelo
);
INSERT INTO itens (categoria_id, embedding)
VALUES (1, '[1,2,3]'), (2, '[4,5,6]'), (1, '[3,1,2]');

-- <-> L2 · <=> cosseno (distância) · <#> produto interno NEGATIVO
SELECT id, embedding <=> '[3,1,2]' AS distancia_cos
FROM itens
ORDER BY embedding <=> '[3,1,2]'
LIMIT 2;`;
const SQL_IDX=`-- o índice só serve à consulta que usa o MESMO operador da opclass
CREATE INDEX ON itens USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);      -- os padrões do pgvector

SET hnsw.ef_search = 100;                   -- padrão: 40

-- ORDER BY embedding <=> ... LIMIT k  -> pode usar o índice
-- ORDER BY embedding <-> ... LIMIT k  -> não pode (opclass é de cosseno)
EXPLAIN SELECT id FROM itens ORDER BY embedding <=> '[3,1,2]' LIMIT 5;`;
const SQL_IVF=`-- crie DEPOIS de carregar os dados: o build roda k-means numa amostra
CREATE INDEX ON itens USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 1000);     -- ponto de partida: linhas/1000 (até 1 milhão)

SET ivfflat.probes = 32;   -- padrão: 1; ponto de partida: sqrt(lists)`;
const SQL_RECALL=`-- gabarito: a mesma consulta sem índice (busca exata)
BEGIN;
SET LOCAL enable_indexscan = off;
SELECT id FROM itens ORDER BY embedding <=> '[3,1,2]' LIMIT 10;
COMMIT;
-- recall@10 = |ids do índice ∩ ids exatos| / 10, médio numa amostra de consultas`;
const SQL_FILTRO=`-- 1) filtro seletivo com poucos valores: índice parcial
CREATE INDEX ON itens USING hnsw (embedding vector_cosine_ops)
  WHERE (categoria_id = 1);

-- 2) pgvector 0.8+: continuar varrendo o índice até completar o LIMIT
SET hnsw.iterative_scan = relaxed_order;    -- ou strict_order
SET ivfflat.iterative_scan = relaxed_order;

-- 3) filtro muito seletivo: B-tree no filtro e distância exata
CREATE INDEX ON itens (categoria_id);`;
const SQL_MIGRA=`-- troca de modelo: coluna nova, backfill, índice novo, virada, limpeza
ALTER TABLE itens ADD COLUMN embedding_c vector(768);
-- (aplicação) recalcula os vetores com o modelo C, em lotes,
--   UPDATE itens SET embedding_c = ... WHERE id = ...
CREATE INDEX CONCURRENTLY itens_emb_c_idx
  ON itens USING hnsw (embedding_c vector_cosine_ops);
-- (aplicação) consultas passam a usar o modelo C + coluna embedding_c
ALTER TABLE itens DROP COLUMN embedding;`;
const PSEUDO_HNSW=`# PSEUDOCÓDIGO da busca no HNSW (didático, não é o código do pgvector)
entrada = ponto_de_entrada_do_topo
for camada in do_topo_ate_1:
    entrada = guloso(entrada, consulta, camada)   # anda p/ o vizinho mais perto
candidatos = busca_em_largura_limitada(entrada, consulta,
                                       camada=0, tamanho=ef_search)
return mais_proximos(candidatos, k)               # k <= ef_search`;

const CON=[
 ['Busca exata (força bruta)','Calcula a distância da consulta para <b>todos</b> os vetores (ou todos os que passam no filtro) e ordena.','Recall 100% por definição, nenhuma estrutura extra, nenhum parâmetro. Custo proporcional a linhas × dimensões: dobra a tabela, dobra o tempo. É o padrão do pgvector sem índice e é o <b>gabarito</b> para medir qualquer índice.','Ler todas as fichas do arquivo.','10 mil vetores de 768 dims: ~10 ms na simulação; 10 milhões: segundos.'],
 ['ANN e recall@k','Approximate nearest neighbors: estruturas que comparam com uma fração dos vetores e aceitam errar alguns vizinhos.','<b>recall@k</b> = fração dos k vizinhos exatos que o índice devolveu. Não é “acerto da resposta”: é fidelidade ao gabarito exato. Todo índice ANN é um ponto na curva recall × latência × memória × tempo de build.','Procurar pelo catálogo em vez de ler todas as estantes: rápido, mas às vezes o livro estava fora da seção.','recall@10 = 0,9: em média 9 dos 10 vizinhos exatos.'],
 ['HNSW','Grafo navegável em camadas: cada vetor liga-se a vizinhos próximos; poucas camadas de cima têm poucos nós e saltos longos, a camada 0 tem todos.','A busca desce gulosamente pelas camadas e, na de baixo, mantém uma fila de <code>ef_search</code> candidatos. <code>m</code>: máximo de ligações por nó por camada (mais recall, mais memória, build mais lento). <code>ef_construction</code>: tamanho da fila durante o build (grafo melhor, build mais lento). <code>ef_search</code>: fila na consulta (mais recall, mais latência), ajustável por sessão sem reconstruir. Não tem etapa de treino: pode ser criado com a tabela vazia.','Avião até a capital, ônibus até a cidade, a pé até a rua.','Padrões do pgvector: m = 16, ef_construction = 64, ef_search = 40.'],
 ['IVFFlat','Divide o espaço em <code>lists</code> grupos com k-means; cada vetor fica na lista do centróide mais próximo.','Na consulta, compara com os centróides, escolhe as <code>probes</code> listas mais próximas e faz busca exata dentro delas. “Flat” = vetores guardados sem compressão. Build mais rápido e índice menor que o HNSW, mas pior curva recall × latência. <b>Precisa de dados para treinar</b> os centróides: crie depois de carregar; se a distribuição mudar muito, reconstrua.','Bairros de uma cidade: você só bate de porta em porta nos bairros mais próximos do endereço.','pgvector sugere começar com lists = linhas/1000 (até 1 milhão) ou √linhas (acima), e probes = √lists. Padrão de probes: 1.'],
 ['Métricas de distância','L2 (<code>&lt;-&gt;</code>), distância de cosseno (<code>&lt;=&gt;</code>) e produto interno negativo (<code>&lt;#&gt;</code>).','Use a métrica para a qual o modelo foi treinado (o model card diz). Com vetores de norma 1: ‖a − b‖² = 2 − 2·cos(a, b) e a·b = cos(a, b), então as três dão <b>o mesmo ranking</b>. Sem normalizar, produto interno favorece vetores longos e L2 penaliza, e os rankings divergem. O <code>&lt;#&gt;</code> devolve o negativo porque o Postgres só varre índices em ordem crescente.','Comparar direções de setas: se todas têm o mesmo comprimento, ângulo e distância contam a mesma história.','q = [1, 0]; a = [0,8; 0,6] (cos 0,8; a·q = 0,8); b = [3; 3] (cos 0,707; b·q = 3). Cosseno e L2 escolhem a; produto interno escolhe b.'],
 ['Filtro + ANN','WHERE aplicado a uma busca que usa índice aproximado.','Sem busca iterativa, o índice devolve ~ef_search candidatos e o filtro roda <b>depois</b>: com filtro de 10% e ef_search 40, sobram ~4 linhas em média (exemplo da documentação do pgvector). Saídas: ef_search maior, busca iterativa (0.8+), índice parcial ou particionamento por valor do filtro, ou B-tree no filtro + busca exata quando o filtro é muito seletivo.','Pegar os 40 livros mais parecidos e só depois descartar os que não são da sua estante.','loja_id = 42 (1% das linhas), ef_search 40: o top-10 volta vazio.'],
 ['Memória do índice','Índices ANN são rápidos quando moram na RAM.','Vetor float4 ocupa 4 bytes × dimensão: 1 milhão × 768 ≈ 3,1 GB só de vetores; 1.536 dims dobra. O HNSW soma as listas de vizinhos (cresce com m). Se o índice não cabe no cache, cada salto vira leitura de disco e a latência explode. Saídas: máquina maior, menos dimensões, meia precisão (o pgvector tem o tipo <code>halfvec</code> desde a 0.7.0), particionar, ou distribuir em vários nós.','Um mapa que não cabe na mesa: você vira página a cada passo.','10 milhões × 768 com m = 16: ~34 GB na simulação.']];

window.TEMA={
id:'ia-bancos-vetoriais',titulo:'Bancos vetoriais: pgvector e alternativas',curto:'Bancos vetoriais',alvo:4,
premissa:'Nível assumido: dev que já fez o lab “Embeddings” (o que é um vetor, similaridade de cosseno, a ideia de HNSW) e conhece EXPLAIN e índices B-tree do lab “Performance de banco”. Aqui o recorte é o armazenamento e o índice: busca exata × aproximada, HNSW × IVFFlat por dentro, métricas, filtro + ANN, troca de modelo e Postgres × banco dedicado. Os produtos, lojas e modelos A, B e C são fictícios. Recall, latência, memória e tempo de build do palco vêm de fórmulas didáticas: são <b>ilustrativos</b>, não benchmark. SQL do pgvector conferido na documentação oficial (README do projeto) em dezembro de 2026; confira a versão instalada.',
palco,
inicio:{titulo:'Achar os vizinhos sem ler a tabela inteira, e saber o que você pagou por isso',
 lead:'Busca vetorial é “me dê os k vetores mais próximos deste”. Com poucos milhares de linhas, comparar com todos é rápido e exato. Com milhões, você precisa de um índice aproximado (ANN), e cada índice é uma troca entre <b>recall</b>, <b>latência</b>, <b>memória</b> e <b>tempo de build</b>. Este lab ensina a ler essa troca no pgvector (HNSW e IVFFlat), a não cair nas armadilhas de filtro, métrica e troca de modelo, e a decidir quando o Postgres basta e quando um banco dedicado se paga.',
 pontos:[['Exata × aproximada','A busca exata é o gabarito: 100% de recall, custo linear. O índice ANN compara com uma fração e erra alguns vizinhos. Meça o recall contra a exata, sempre.'],
  ['HNSW × IVFFlat','HNSW: grafo em camadas, melhor curva recall × latência, mais memória e build mais lento, não precisa de dados para nascer. IVFFlat: listas de k-means, build rápido e índice menor, precisa de dados para treinar e de probes bem ajustado.'],
  ['As armadilhas','Filtro aplicado depois do índice devolve menos que k. Vetores sem normalizar mudam o ranking conforme a métrica. Trocar de modelo exige recalcular tudo: dimensão diferente quebra alto; mesma dimensão quebra calado.'],
  ['Postgres × dedicado','Ficar no Postgres dá transação, JOIN e filtro com o dado de verdade e um sistema a menos. Um banco dedicado ajuda quando o índice não cabe num servidor ou o volume pede distribuição, e cobra cópia assíncrona, dado velho e mais operação.'],
  ['O palco','Consulta → Embedder → Planner do Postgres → Exata, HNSW ou IVFFlat → WHERE → Top-10. À direita, a Tabela e um banco Dedicado opcional. Contadores: recall@10 contra a busca exata, latência, itens devolvidos, memória do índice e falhas.']]},
labIntro:'Mude tamanho, índice, parâmetros, filtro, métrica, modelo e onde ficam os vetores. Cada passada roda 6 consultas e mede recall@10 contra a busca exata. Abaixo, a conta de memória e de candidatos da configuração atual.',

context:[
 {titulo:'10 mil vetores: a busca exata basta',cfg:{nI:0,idx:0},texto:'Um catálogo fictício de produtos com descrições embutidas por um modelo de 768 dimensões. Com 10 mil linhas, o Postgres compara a consulta com todas e devolve o top-10 exato em poucos ms. Nenhum índice, nenhum parâmetro.',olhe:'recall 100% e latência de ~10 ms (ilustrativa).',foco:['exata','topk']},
 {titulo:'10 milhões: a exata vira segundos',cfg:{nI:2,idx:0},texto:'O catálogo cresceu mil vezes. A busca exata continua perfeita, mas compara com 10 milhões de vetores a cada consulta.',olhe:'a latência em segundos e o nó Exata em alerta.',foco:['exata','tab']},
 {titulo:'HNSW: milissegundos, recall menor que 100%',cfg:{nI:2,idx:1},texto:'Com HNSW nos padrões do pgvector, a consulta anda pelo grafo e compara com poucos milhares de vetores. Paga com ~34 GB de índice na RAM, mais de uma hora de build (ilustrativo) e alguns vizinhos perdidos.',olhe:'recall ~94%, latência ~15 ms e o contador de memória.',foco:['hnsw']},
 {titulo:'Filtro por loja: o top-10 volta vazio',cfg:{filtro:2},texto:'A busca agora é só dos produtos da loja 42 (1% das linhas). O HNSW traz os 40 candidatos mais próximos de todo o catálogo e só então o WHERE descarta quem não é da loja. Quase ninguém sobra.',olhe:'“Itens devolvidos” em 0 de 10 e o nó WHERE em alerta.',foco:['hnsw','filt']},
 {titulo:'Trocar o modelo sem reindexar',cfg:{mod:2},texto:'O time trocou o modelo de embedding das consultas por outro, também de 768 dimensões. Nenhum erro, nenhuma latência estranha. E o top-10 virou sorteio: vetores de modelos diferentes não moram no mesmo espaço.',olhe:'recall ~3% sem um único erro no contador.',foco:['emb','topk']},
 {titulo:'100 milhões: não cabe num servidor',cfg:{nI:3},texto:'Com 100 milhões de vetores, o HNSW passa de 300 GB e não cabe nos 48 GB de cache do servidor do palco. Cada salto vira leitura de disco. É aqui que distribuir (num banco dedicado ou particionando) entra na conversa, com custos próprios.',olhe:'o HNSW em alerta “não cabe RAM” e a latência ×30.',foco:['hnsw','ded']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../embeddings/">Embeddings</a> (vetores, cosseno, ideia do HNSW) e <a href="../performance-banco/">Performance de banco</a> (EXPLAIN, B-tree, seq scan). Ajuda ter feito <a href="../rag/">RAG</a>. <b>Este lab não ensina</b> escolha de modelo de embedding, chunking, busca híbrida com BM25, reranking nem quantização de produto (PQ) em detalhe. <b>Propriedade a preservar:</b> o top-k devolvido é fiel ao top-k exato (recall medido), completo mesmo com filtro, gerado pelo mesmo modelo dos vetores gravados, dentro do orçamento de latência e de memória.</p>'],
  ['Por que “aproximado” é aceitável','<p>Embeddings já são uma aproximação do significado: o vizinho exato nº 7 e o nº 12 costumam ser igualmente úteis. Trocar 100% por 95% de recall em troca de 100× menos latência quase sempre vale, <b>desde que você meça</b> o recall e saiba onde ele cai (filtros, dados novos, parâmetros baixos). Em casos em que perder um vizinho é inaceitável (deduplicação jurídica, auditoria), a exata ou a exata sobre um filtro seletivo continua sendo opção.</p>'],
  ['HNSW por dentro, com intuição correta','<p>Cada vetor recebe um nível máximo sorteado (a maioria fica só na camada 0; poucos sobem). Na inserção, o algoritmo busca os vizinhos do novo vetor em cada camada e o liga a até <code>m</code> deles (na camada 0, o limite é maior). A busca começa no topo, anda gulosamente até o nó mais próximo, desce e repete; na camada 0 mantém uma fila de <code>ef_search</code> candidatos e devolve os k melhores.</p><p>Por que erra: a busca é gulosa e local; se o grafo não tem um caminho “descendo” até a região certa, ela para num ótimo local. Mais <code>m</code> e mais <code>ef_construction</code> fazem um grafo mais conectado; mais <code>ef_search</code> explora mais na hora. <code>ef_search</code> menor que k limita quantos resultados podem voltar.</p>'],
  ['IVFFlat por dentro, com intuição correta','<p>No build, o pgvector roda k-means numa amostra das linhas para achar <code>lists</code> centróides e põe cada vetor na lista do centróide mais próximo. Na consulta, ordena os centróides pela distância à consulta, abre as <code>probes</code> listas mais próximas e compara com todos os vetores delas.</p><p>Por que erra: o vizinho verdadeiro pode estar numa lista vizinha que não foi aberta (fronteira entre grupos). <code>probes</code> = <code>lists</code> vira busca exata. Por que precisa de dados: sem amostra, os centróides não representam a distribuição, e as listas ficam desbalanceadas. Inserções depois do build entram na lista mais próxima, mas os centróides não mudam: se a distribuição muda muito, reconstrua.</p>'],
  ['Simplificações do palco','<p>Recall, latência, memória e build saem de fórmulas monotônicas escolhidas para o efeito de cada parâmetro ter o sinal certo; os valores são <b>ilustrativos</b>. O filtro sem busca iterativa devolve exatamente ⌊candidatos × seletividade⌋ itens (a vida real varia por consulta). O “dedicado” é genérico: filtra durante a busca e replica de forma assíncrona; produtos reais variam e precisam ser avaliados um a um. O Postgres do palco é um servidor com 48 GB de cache (ilustrativo); existe Postgres maior, réplicas e particionamento.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto + Passos “pgvector do zero”.</li><li>Passos “HNSW × IVFFlat” + Lab com os presets.</li><li>Passos “Filtro, troca de modelo e escala” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Busca exata no Postgres (sem índice vetorial)','Até dezenas de milhares de vetores; ou filtro muito seletivo com B-tree (poucos milhares de linhas sobram); ou quando recall 100% é requisito.','Milhões de vetores sem filtro seletivo e orçamento de dezenas de ms.','Zero parâmetro, zero memória extra, recall perfeito; latência linear no número de linhas comparadas.'],
   ['pgvector HNSW','Milhões de vetores num servidor cujo cache comporta o índice; consultas com orçamento de ms; dados que chegam aos poucos (não precisa de treino).','O índice não cabe na RAM; build longo inviável na janela de manutenção; filtro muito seletivo sem busca iterativa.','Melhor curva recall × latência; mais memória (cresce com m) e build mais lento (cresce com m e ef_construction).'],
   ['pgvector IVFFlat','Build rápido e índice menor importam mais que o último ponto de recall; dados já carregados e com distribuição estável.','Tabela vazia ou distribuição que muda muito depois do build; quem esquece de ajustar probes (padrão 1).','Build barato e menos memória; recall depende de probes e de centróides atualizados (reindexar).'],
   ['Banco vetorial dedicado','O índice não cabe num servidor mesmo com halfvec/particionamento; volume de consultas pede vários nós; o time já opera esse sistema.','O dado de verdade e os filtros estão no Postgres e o volume cabe nele; o time não tem como operar mais um sistema.','Escala horizontal; paga com cópia assíncrona (dado velho), filtros duplicados, outra autenticação, backup e monitoração, e sem transação com o dado de origem.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Filtro devolve menos que k','<p><b>Como acontece:</b> o índice aproximado entrega ~ef_search candidatos e o WHERE roda depois. <b>Impacto:</b> a tela mostra 3 produtos onde deviam ser 10; o RAG recebe contexto pobre, sem erro nenhum. <b>Detecção:</b> métrica de “itens devolvidos &lt; k” por consulta, recall medido <b>com</b> os filtros reais. <b>Recuperação:</b> busca iterativa (pgvector 0.8+), ef_search maior, índice parcial para valores frequentes, ou B-tree + exata quando o filtro é muito seletivo.</p>'],
   ['Troca de modelo sem reindexar','<p>Dimensão diferente: erro em toda consulta (barulhento, bom). Mesma dimensão: nenhum erro e resultados sem sentido (silencioso, perigoso). <b>Mitigação:</b> gravar o nome do modelo junto do vetor, coluna nova + backfill + índice novo + virada coordenada de consulta e base, e um teste que compare o modelo da consulta com o da coluna.</p>'],
   ['Índice fora da memória','<p>HNSW e IVFFlat dependem de acesso aleatório rápido. Se o índice cresce além do cache, a latência pode subir uma ordem de grandeza sem mudança de código. <b>Sinais:</b> leituras de disco e latência p95 subindo com o tamanho da tabela. <b>Saídas:</b> menos dimensões ou meia precisão, máquina maior, particionar, distribuir.</p>'],
   ['Recall que cai em silêncio','<p>Dados novos, ef_search reduzido para “ganhar ms”, IVFFlat com centróides velhos ou probes no padrão 1: o recall cai sem erro. <b>Mitigação:</b> job que mede recall@k numa amostra fixa de consultas contra a busca exata (<code>SET LOCAL enable_indexscan = off</code>) e alerta abaixo da meta.</p>'],
   ['Custo de mais um sistema','<p>Banco dedicado = pipeline de cópia (CDC ou dupla escrita), atraso e itens apagados ainda visíveis, filtros e permissões replicados, backup, upgrade e plantão próprios. Revalidar IDs no banco de origem fecha o buraco do dado velho, ao custo de uma ida a mais.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual opção preserva recall, latência e operação? Pense antes de abrir.',itens:[
   ['Base de ajuda interna com 30 mil trechos; o time só opera Postgres.','Busca exata no Postgres (ou HNSW por folga)','Dezenas de milhares de vetores cabem numa busca exata em ms; o índice é opcional.'],
   ['8 milhões de produtos, 768 dims, servidor com cache de sobra, orçamento de 30 ms.','pgvector HNSW','O índice cabe na RAM e o grafo entrega ms com recall alto, ajustando ef_search.'],
   ['Busca por produto sempre filtrada pela loja; cada loja tem ~0,5% das linhas.','B-tree em loja_id + exata, ou busca iterativa','Filtro seletivo: sobra pouca coisa para comparar; ANN com pós-filtro devolveria quase nada.'],
   ['Carga diária completa da tabela, janela de manutenção curta, recall 90% basta.','pgvector IVFFlat (reconstruído após a carga)','Build barato e dados prontos para treinar; ajuste probes para a meta.'],
   ['400 milhões de vetores, vários mil consultas por segundo, time de plataforma já opera um cluster vetorial.','Banco vetorial dedicado','Não cabe num servidor; distribuir é o caminho, com revalidação no dado de origem.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'As contas, conferidas',head:['Caso','Conta','Resultado'],rows:[
  ['Vetores unitários: L2 × cosseno','‖a − b‖² = ‖a‖² + ‖b‖² − 2a·b = 1 + 1 − 2cos','‖a − b‖² = <b>2 − 2·cos</b>: mesmo ranking'],
  ['q = [1, 0]; a = [0,8; 0,6]; b = [3; 3]','cos(a) = 0,8; cos(b) = 3/4,243 = 0,707; a·q = 0,8; b·q = 3; ‖q − a‖ = 0,632; ‖q − b‖ = 3,606','Cosseno e L2: <b>a</b>. Produto interno: <b>b</b>'],
  ['Memória só dos vetores, float4','1.000.000 × 768 × 4 bytes','≈ <b>3,1 GB</b> (1.536 dims: 6,1 GB)'],
  ['Filtro 10% depois de 40 candidatos','40 × 0,10','~<b>4</b> linhas (exemplo do README do pgvector)'],
  ['lists para 1 milhão / 10 milhões','1.000.000/1000; √10.000.000','<b>1.000</b>; <b>≈ 3.162</b>'],
  ['probes inicial para lists = 1.000','√1000','≈ <b>32</b>']],nota:'Identidade e exemplos conferidos com script (NumPy) no preparo do lab.'}],

passosCfg:{nI:1,idx:1},
passos:[
 {titulo:'pgvector do zero',intro:'Tipo, operadores, índice e como saber se o índice foi usado.',passos:fl([
  ['O tipo vector','A coluna tem dimensão fixa, a do modelo. Gravar ou comparar vetor de outra dimensão é erro.',SQL_BASE],
  ['Os três operadores','<code>&lt;-&gt;</code> L2, <code>&lt;=&gt;</code> distância de cosseno (1 − similaridade), <code>&lt;#&gt;</code> produto interno negativo. Todos são distâncias: ORDER BY crescente.',null],
  ['Índice casado com o operador','A opclass (<code>vector_cosine_ops</code>, <code>vector_l2_ops</code>, <code>vector_ip_ops</code>) define qual operador o índice acelera. ORDER BY com outro operador, ou sem LIMIT, cai na busca exata.',SQL_IDX],
  ['O planner decide','Confira com EXPLAIN que o plano usa o índice. Sem índice, ou com operador diferente, o plano é seq scan + sort: exato e linear.',null],
  ['Medir recall contra a exata','A mesma consulta com <code>enable_indexscan = off</code> é o gabarito. Recall@10 numa amostra de consultas é o número que você acompanha.',SQL_RECALL]],
  [{foco:['tab'],cfg:{idx:0,nI:0}},{foco:['exata','topk'],caminho:['plan','exata','filt','topk'],cfg:{idx:0,nI:0}},{foco:['plan','hnsw'],caminho:['emb','plan','hnsw']},{foco:['plan'],caminho:['emb','plan']},{foco:['topk'],caminho:['hnsw','filt','topk']}])},
 {titulo:'HNSW × IVFFlat',intro:'Duas estruturas, dois jeitos de errar e de gastar memória.',passos:fl([
  ['HNSW: a busca','Desce pelas camadas de forma gulosa e, na de baixo, explora com uma fila de ef_search candidatos.',PSEUDO_HNSW],
  ['HNSW: m e ef_construction','Definidos no CREATE INDEX: grafo mais conectado = mais recall, mais memória e build mais lento. Mudar exige reconstruir.',null],
  ['HNSW: ef_search','Ajustável por sessão/transação (<code>SET hnsw.ef_search</code> ou <code>SET LOCAL</code>): o botão barato de recall × latência.',null],
  ['IVFFlat: listas e probes','k-means no build, busca exata nas probes listas mais próximas. probes padrão = 1: recall baixo até você ajustar.',SQL_IVF],
  ['IVFFlat: treino','Crie depois de carregar os dados. Criado com a tabela vazia, os centróides não representam nada.',null],
  ['Build e memória','<code>maintenance_work_mem</code> maior acelera o build do HNSW quando o grafo cabe nela (sem esgotar a RAM do servidor). Planeje a memória do índice <b>antes</b> do build.',null]],
  [{foco:['hnsw'],cfg:{nI:2,idx:1}},{foco:['hnsw'],cfg:{nI:2,idx:1,m:32}},{foco:['hnsw'],cfg:{nI:2,idx:1,ef:100}},{foco:['ivf'],caminho:['plan','ivf'],cfg:{idx:2,probes:32}},{foco:['ivf'],cfg:{idx:2,probes:32,treino:false}},{foco:['hnsw'],cfg:{nI:2,idx:1,m:48,mod:3}}])},
 {titulo:'Filtro, troca de modelo e escala',intro:'Os três lugares onde o recall cai sem erro.',passos:fl([
  ['Filtro depois do índice','Com ef_search 40 e filtro de 1%, o top-10 volta vazio. Subir ef_search ajuda só até certo ponto.',null],
  ['Três saídas para o filtro','Índice parcial (poucos valores frequentes), busca iterativa (0.8+) e B-tree + exata (filtro muito seletivo).',SQL_FILTRO],
  ['Métrica e normalização','Normalize na gravação e na consulta se for usar produto interno; com norma 1, cosseno, L2 e produto interno ordenam igual.',null],
  ['Troca de modelo','Coluna nova, backfill em lotes, índice novo sem bloquear escrita, virada coordenada e limpeza. Mesma dimensão não significa compatível.',SQL_MIGRA],
  ['Quando o servidor não basta','Índice maior que o cache: reduza (dimensão, meia precisão), particione, ou distribua. Distribuir em sistema separado traz cópia assíncrona: revalide IDs na origem.',null]],
  [{foco:['filt'],caminho:['hnsw','filt'],cfg:{filtro:2}},{foco:['exata','filt'],caminho:['plan','exata','filt'],cfg:{filtro:2,idx:0}},{foco:['hnsw'],cfg:{op:2,norm:false}},{foco:['emb','tab'],cfg:{mod:4}},{foco:['ded','tab'],caminho:['emb','ded'],cfg:{nI:3,onde:3,revalida:true}}])}],

cenarios:[
 Q('Catálogo de 10 milhões, HNSW com ef_search = 10 e m = 4 para “ganhar latência”. O que acontece?',['Recall continua ~94%, só mais rápido','Fica muito rápido e o recall cai para ~55%','Fica mais lento','O índice dá erro'],1,
  'Grafo pouco conectado (m = 4) e fila curta (ef = 10): a busca gulosa para em vizinhos “bons o bastante”. Latência baixa, recall ruim, e nenhum erro avisa.',
  {titulo:'HNSW econômico demais',situacao:'10 milhões, m = 4, ef_search = 10.',skill:'hnsw',setup:{nI:2,idx:1,m:4,ef:10},antes:{nI:2,idx:1},rotulo:'m = 4, ef = 10',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall@10 ${pct(m.rec)}, latência ${msf(m.lat)} (ilustrativa).`:'—'},
   erros:['Medir só latência ao ajustar parâmetros.','Achar que recall baixo gera erro.']}),
 Q('IVFFlat em 1 milhão, lists = 1.000, probes no padrão (1). Recall?',['~95%','~36%: só 1 de 1.000 listas é aberta','100%','0%'],1,
  'Com probes = 1, o vizinho verdadeiro só é achado se estiver na única lista aberta. O ponto de partida sugerido é probes ≈ √lists ≈ 32.',
  {titulo:'probes no padrão',situacao:'IVFFlat recém-criado, sem ajustar probes.',skill:'ivf',setup:{idx:2,probes:1},rotulo:'probes = 1',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall@10 ${pct(m.rec)}, latência ${msf(m.lat)}.`:'—'},
   erros:['Esquecer que o padrão de probes é 1.','Aumentar lists achando que melhora recall.']}),
 Q('O IVFFlat foi criado na migration, com a tabela ainda vazia; os dados chegaram depois. Mesmo com probes = 40:',['Recall ~97%, igual a um índice novo','Recall ruim e latência alta: os centróides não representam os dados','Erro na consulta','Recall 100%'],1,
  'O k-means do build não tinha amostra. Os vetores caem em listas desbalanceadas e as probes abertas não são as certas. Recriar o índice depois da carga resolve.',
  {titulo:'IVFFlat sem treino',situacao:'Índice criado antes da carga, probes = 40.',skill:'ivf',setup:{idx:2,probes:40,treino:false},antes:{idx:2,probes:40},rotulo:'tabela vazia no build',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall@10 ${pct(m.rec)}, latência ${msf(m.lat)}.`:'—'},
   erros:['Criar IVFFlat na migration inicial.','Ajustar probes sem reconstruir o índice.']}),
 Q('Busca filtrada por loja (1% das linhas), HNSW com ef_search 40, sem busca iterativa. Quantos itens voltam?',['10','~4','0','Erro'],2,
  '40 candidatos × 1% = 0,4: quase sempre nenhum. O filtro roda depois do índice. Com categoria de 10%, voltariam ~4.',
  {titulo:'Filtro seletivo',situacao:'WHERE loja_id = 42 em cima do HNSW.',skill:'filtro',setup:{filtro:2},rotulo:'filtro 1%',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`${f1(m.ret).replace(',0','')} de 10 itens; recall@10 ${pct(m.rec)}.`:'—'},
   erros:['Testar a busca sem os filtros de produção.','Achar que o banco “completa” o LIMIT sozinho.']}),
 Q('Vetores gravados sem normalizar e a consulta com <code>&lt;#&gt;</code> (produto interno). O modelo foi treinado para cosseno. O recall@10 contra o gabarito de cosseno…',['Fica igual','Cai para perto de 60%: vetores longos sobem no ranking','Sobe','Vira erro'],1,
  'Produto interno = ‖a‖·‖b‖·cos. Sem norma 1, o comprimento do vetor entra na nota e itens “grandes” passam na frente. Normalizar faz as três métricas ordenarem igual.',
  {titulo:'Métrica sem normalização',situacao:'Produto interno sobre vetores de norma variável.',skill:'metrica',setup:{op:2,norm:false},antes:{op:0,norm:false},rotulo:'<#> sem normalizar',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall@10 ${pct(m.rec)} contra o gabarito de cosseno.`:'—'},
   erros:['Escolher produto interno “por ser mais rápido” sem normalizar.','Achar que o cosseno também muda com a norma.']}),
 Q('O time trocou o modelo das consultas para C (768 dims, como o A da base) e não reindexou. O que o monitoramento mostra?',['Erro de dimensão em toda consulta','Nada de anormal em erros e latência; o recall vai a ~3%','Latência ×10','Recall ~90%'],1,
  'Mesma dimensão: o pgvector compara sem reclamar. Os espaços dos modelos não têm relação, e o top-10 vira sorteio. Com o modelo B (1024), haveria erro em toda consulta: barulhento, e por isso menos perigoso.',
  {titulo:'Modelo trocado em silêncio',situacao:'Consulta em C, base em A.',skill:'migracao',setup:{mod:2},rotulo:'C × A',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall@10 ${pct(m.rec)}; erros ${m.erros}; latência ${msf(m.lat)}.`:'—'},
   erros:['Confiar que “sem erro” significa “compatível”.','Trocar modelo da consulta e da base em deploys separados.']}),
 Q('100 milhões de vetores, HNSW, um servidor Postgres com 48 GB de cache. A latência média…',['~15 ms','Centenas de ms: o índice (~337 GB) não cabe e cada salto vai ao disco','Igual à busca exata','Erro de memória'],1,
  'O algoritmo é o mesmo; o meio mudou. Sem o índice na RAM, o acesso aleatório do grafo vira I/O. Recall igual, latência ×30 na simulação.',
  {titulo:'Não cabe na RAM',situacao:'100 milhões num servidor.',skill:'onde',setup:{nI:3},antes:{nI:2},rotulo:'100 milhões',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P),r=sim(P.cfg);return m?`Índice ${Math.round(r.gb)} GB; latência ${msf(m.lat)}; recall ${pct(m.rec)}.`:'—'},
   erros:['Projetar só pelo recall e esquecer a memória.','Achar que mais CPU resolve I/O.']}),
 Q('100 milhões num banco dedicado com 8 nós, sem revalidar IDs no Postgres. O que aparece?',['Nada: dedicado é consistente','Latência baixa, mas de vez em quando volta um produto já apagado','Recall 100%','Erro de dimensão'],1,
  'A cópia é assíncrona: entre apagar no Postgres e apagar no dedicado há atraso. Revalidar os IDs na origem custa uma ida a mais e fecha o buraco.',
  {titulo:'Dado velho no dedicado',situacao:'8 nós, cópia assíncrona, sem revalidação.',skill:'onde',setup:{nI:3,onde:3},rotulo:'dedicado sem revalidar',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Latência ${msf(m.lat)}; ${m.velhos} item(ns) apagado(s) em 6 consultas.`:'—'},
   erros:['Tratar o banco dedicado como fonte da verdade.','Esquecer exclusões e permissões na cópia.']})],

skills:[
 {id:'exata',nome:'Busca exata × aproximada (ANN)',curto:'Exata × ANN',
  main:Q('Busca exata em 10 milhões de vetores de 768 dims. O que acontece com recall e latência?',['Recall 100%, latência em segundos','Recall ~94%, latência em ms','Recall 100%, latência em ms'],0,'A exata é perfeita e linear: compara com todos.',
   {setup:{nI:2,idx:0},rotulo:'exata em 10 milhões',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall ${pct(m.rec)}, latência ${msf(m.lat)}.`:'—'}}),
  nar:Q('O que recall@10 = 0,9 significa?',['90% das respostas do usuário estão corretas','Em média 9 dos 10 vizinhos exatos foram devolvidos','A distância média é 0,9'],1,'Recall é fidelidade à busca exata, não qualidade da resposta final.'),
  devil:Q('“Recall menor que 100% é inaceitável; nunca use ANN.” Procede?',['Procede','Depende: embeddings já aproximam significado; com recall medido e alto, trocar 5% por 100× de latência costuma valer, salvo requisito de exatidão','Procede só com HNSW'],1,'Decida pela meta de recall e pelo orçamento, medindo.'),
  explica:'<b>Exata</b>: compara com todas as linhas; recall 100%, custo linear; ótima até dezenas de milhares de vetores ou depois de um filtro seletivo, e sempre o gabarito. <b>ANN</b> (HNSW, IVFFlat): compara com uma fração; latência baixa, recall &lt; 100%, mais memória e build. Escolha pela meta de recall e pela latência, e meça um contra o outro.',
  reteste:Q('Base de 20 mil trechos, orçamento de 50 ms. Precisa de índice ANN?',['Sim, sempre','Provavelmente não: a exata cabe no orçamento com recall 100%','Sim, IVFFlat'],1,'Índice é custo; só pague quando a exata não cabe.'),
  tarefa:{texto:'Catálogo com <b>10 milhões</b> de vetores e busca exata em segundos. Leve a <b>latência média a ≤ 50 ms</b> com <b>recall@10 ≥ 90%</b> e o índice <b>cabendo na RAM</b>.',setup:{nI:2,idx:0},restricao:c=>c.nI===2&&c.onde===0&&c.filtro===0,
   check:P=>{const m=passada(P);return !!m&&m.lat<=50&&m.rec>=.9&&m.cabe&&m.erros===0},dica:'Qual estrutura compara com uma fração dos vetores? Os padrões dela já bastam?',ok:'Índice aproximado: milissegundos com recall alto, pagando memória e build. O gabarito continua sendo a busca exata.'}},
 {id:'hnsw',nome:'HNSW: m, ef_construction e ef_search',curto:'HNSW',
  main:Q('10 milhões, HNSW com m = 4 e ef_search = 10. Qual a causa do recall baixo?',['O HNSW não funciona acima de 1 milhão','Grafo pouco conectado e fila de busca curta: a busca gulosa para cedo','A métrica errada'],1,'Pouca ligação + pouca exploração.',
   {setup:{nI:2,idx:1,m:4,ef:10},rotulo:'HNSW econômico',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall ${pct(m.rec)}, latência ${msf(m.lat)}.`:'—'}}),
  nar:Q('Qual parâmetro dá para mudar sem reconstruir o índice?',['m','ef_construction','ef_search'],2,'ef_search é de sessão; m e ef_construction são do build.'),
  devil:Q('“Então ponha m = 48 e ef_construction = 256 em tudo.” Problema?',['Nenhum','Mais memória e build bem mais lento; com vetores maiores, o índice pode deixar de caber na RAM','Recall cai'],1,'Cada ponto de recall tem preço em memória e build.'),
  explica:'<b>m</b>: ligações por nó; mais recall, mais memória e build mais lento. <b>ef_construction</b>: fila do build; grafo melhor, build mais lento. <b>ef_search</b>: fila da consulta; mais recall, mais latência, ajustável por sessão. Ajuste: comece pelos padrões (16, 64, 40), meça recall@k contra a exata e suba ef_search até a meta; mexa em m/ef_construction só se ef_search sozinho não chega lá dentro do orçamento.',
  reteste:Q('O recall caiu de 96% para 91% depois que a tabela dobrou. Primeiro ajuste barato?',['Reconstruir com m = 48','Subir ef_search e medir','Trocar para IVFFlat'],1,'Botão de sessão antes de reconstruir.'),
  tarefa:{texto:'HNSW em 10 milhões com <b>m = 4</b> e <b>ef_search = 10</b>. Chegue a <b>recall@10 ≥ 97%</b> com <b>latência ≤ 40 ms</b> e o índice cabendo na RAM.',setup:{nI:2,idx:1,m:4,ef:10},restricao:c=>c.nI===2&&c.idx===1&&c.onde===0&&c.filtro===0,
   check:P=>{const m=passada(P);return !!m&&m.rec>=.97&&m.lat<=40&&m.cabe},dica:'Um parâmetro é de sessão e outro é do grafo. Quanto cada ponto de recall custa em ms?',ok:'Grafo razoavelmente conectado e fila de busca suficiente: recall na meta sem estourar latência nem memória.'}},
 {id:'ivf',nome:'IVFFlat: lists, probes e treino',curto:'IVFFlat',
  main:Q('IVFFlat em 1 milhão com lists = 1.000 e probes = 1. Por que o recall fica ~36%?',['lists pequeno demais','Só 1 lista é aberta: vizinhos em listas vizinhas ficam de fora','O k-means falhou'],1,'probes padrão = 1.',
   {setup:{idx:2,probes:1},rotulo:'probes = 1',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall ${pct(m.rec)}.`:'—'}}),
  nar:Q('O que acontece com probes = lists?',['Erro','Vira busca exata (todas as listas abertas)','Recall cai'],1,'Abrir todas = comparar com todos.'),
  devil:Q('“IVFFlat na migration inicial, junto com o CREATE TABLE: fica pronto para quando os dados chegarem.” Bom plano?',['Sim','Não: o build treina os centróides com os dados existentes; com a tabela vazia, eles não representam nada','Sim, se probes for alto'],1,'Crie depois da carga (ou use HNSW, que não treina).'),
  explica:'<b>lists</b>: quantos grupos o k-means cria (ponto de partida: linhas/1000 até 1 milhão, √linhas acima). <b>probes</b>: quantas listas abrir na consulta (padrão 1; ponto de partida √lists); mais probes, mais recall e latência. <b>Treino</b>: o build usa os dados que já estão na tabela; crie depois de carregar e reconstrua se a distribuição mudar. Comparado ao HNSW: build mais rápido, índice menor, pior curva recall × latência.',
  reteste:Q('A tabela tinha 100 mil linhas no build e hoje tem 5 milhões com outro perfil de produto. O que fazer?',['Nada','Reconstruir o IVFFlat (lists novo, centróides novos)','Só subir probes'],1,'Centróides não se atualizam sozinhos.'),
  tarefa:{texto:'IVFFlat em 1 milhão, <b>criado com a tabela vazia</b> e <b>probes = 1</b>. Mantendo IVFFlat, chegue a <b>recall@10 ≥ 95%</b> com <b>latência ≤ 50 ms</b>.',setup:{idx:2,probes:1,treino:false},restricao:c=>c.idx===2&&c.nI===1&&c.onde===0&&c.filtro===0,
   check:P=>{const m=passada(P);return !!m&&m.rec>=.95&&m.lat<=50},dica:'Dois problemas: um é do build, outro é da consulta. Qual número de probes a documentação sugere como ponto de partida, e quanto passa dele?',ok:'Centróides treinados com os dados e probes perto de √lists: recall na meta, latência controlada.'}},
 {id:'metrica',nome:'Métricas de distância e normalização',curto:'Métricas',
  main:Q('Vetores sem normalizar, consulta com <code>&lt;#&gt;</code>, modelo treinado para cosseno. Por que o recall cai?',['<#> é aproximado','O produto interno inclui o comprimento dos vetores: itens “longos” sobem','O índice não é usado'],1,'a·b = ‖a‖·‖b‖·cos.',
   {setup:{op:2,norm:false},rotulo:'<#> sem normalizar',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Recall ${pct(m.rec)}.`:'—'}}),
  nar:Q('Com vetores de norma 1, cosseno, L2 e produto interno…',['Dão rankings diferentes','Dão o mesmo ranking','Só L2 funciona'],1,'‖a − b‖² = 2 − 2cos e a·b = cos.'),
  devil:Q('“O índice foi criado com vector_cosine_ops; posso ordenar por &lt;-&gt; que ele ajuda do mesmo jeito.” Procede?',['Procede','Não: o índice só atende o operador da opclass; com outro operador o plano cai na busca exata','Procede se os vetores forem normalizados'],1,'Opclass e operador andam juntos (confira com EXPLAIN).'),
  explica:'<b>&lt;-&gt;</b> L2, <b>&lt;=&gt;</b> distância de cosseno, <b>&lt;#&gt;</b> produto interno negativo (o Postgres só varre índice em ordem crescente). Use a métrica do modelo. Com norma 1, as três ordenam igual e o produto interno é a conta mais barata; sem normalizar, só o cosseno ignora o comprimento. Índice e consulta precisam usar a mesma opclass/operador.',
  reteste:Q('q = [1, 0], a = [0,8; 0,6], b = [3; 3]. Qual vence por produto interno?',['a','b','Empate'],1,'a·q = 0,8; b·q = 3. Por cosseno, a vence (0,8 × 0,707).'),
  tarefa:{texto:'O time quer manter <b>produto interno</b> (<code>&lt;#&gt;</code>), mas o recall está ~57%. Faça o <b>recall@10 ≥ 90%</b> sem trocar de operador.',setup:{op:2,norm:false},restricao:c=>c.op===2&&c.onde===0&&c.filtro===0,
   check:P=>{const m=passada(P);return !!m&&m.rec>=.9},dica:'Qual propriedade dos vetores faz o produto interno ordenar como o cosseno?',ok:'Com norma 1, produto interno = cosseno: mesma ordem, conta barata. Normalize na gravação e na consulta.'}},
 {id:'filtro',nome:'Filtro + ANN: poucos resultados após filtrar',curto:'Filtro',
  main:Q('HNSW com ef_search 40 e WHERE loja_id = 42 (1% das linhas). Quantos itens voltam no top-10?',['10','~4','~0'],2,'40 × 1% = 0,4.',
   {setup:{filtro:2},rotulo:'filtro 1%',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`${f1(m.ret).replace(',0','')} de 10.`:'—'}}),
  nar:Q('Sem busca iterativa, o WHERE é aplicado…',['Antes do índice','Depois dos candidatos do índice','Em paralelo'],1,'Por isso sobram ~ef_search × seletividade.'),
  devil:Q('“Basta ef_search = 400.” Com filtro de 1%, resolve?',['Resolve','Não: 400 × 1% ≈ 4 itens, e a latência sobe; busca iterativa, índice parcial ou B-tree + exata servem melhor','Resolve com m maior'],1,'Seletividade baixa pede outra estratégia, não só fila maior.'),
  explica:'Índice aproximado + WHERE = <b>pós-filtro</b>: sobram ~candidatos × seletividade. Saídas: <b>ef_search</b> maior (filtros moderados), <b>busca iterativa</b> (pgvector 0.8+, continua varrendo até completar o LIMIT, com teto como <code>hnsw.max_scan_tuples</code>), <b>índice parcial</b> ou particionamento para poucos valores frequentes, <b>B-tree + exata</b> quando o filtro deixa poucas linhas. Teste sempre com os filtros reais.',
  reteste:Q('Filtro de categoria (10%), ef_search 40. Quantos voltam, em média?',['~4','~10','~40'],0,'40 × 10% = 4 (o exemplo da documentação).'),
  tarefa:{texto:'Busca por <b>loja (1% das linhas)</b> em 1 milhão: o top-10 volta vazio. Devolva <b>10 de 10</b> itens com <b>recall@10 ≥ 90%</b> e <b>latência ≤ 50 ms</b>, sem tirar o filtro.',setup:{filtro:2},restricao:c=>c.filtro===2&&c.onde===0&&c.nI===1,
   check:P=>{const m=passada(P);return !!m&&m.ret>=10&&m.rec>=.9&&m.lat<=50},dica:'Quantas linhas sobram depois do filtro? Comparar com todas elas custa quanto? Compare com a busca iterativa.',ok:'Com filtro muito seletivo, comparar exatamente as poucas linhas filtradas (ou abrir listas inteiras no IVFFlat) é mais rápido e completo que esperar o grafo achar 10 da loja.'}},
 {id:'migracao',nome:'Trocar o modelo de embedding',curto:'Troca de modelo',
  main:Q('Consultas com o modelo C (768), base com o A (768). O que o monitoramento de erros mostra?',['Erro de dimensão','Nada: zero erros, e o recall a ~3%','Timeout'],1,'Mesma dimensão não é mesmo espaço.',
   {setup:{mod:2},rotulo:'C × A',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Erros ${m.erros}; recall ${pct(m.rec)}.`:'—'}}),
  nar:Q('E com o modelo B (1024) contra a base A (768)?',['Funciona','Erro em toda consulta: dimensões diferentes','Recall 50%'],1,'O tipo vector(768) não aceita comparação com 1024.'),
  devil:Q('“Para trocar de modelo, recalcule só os vetores novos daqui para frente.” Procede?',['Procede','Não: vetores de modelos diferentes não são comparáveis; a base inteira precisa ser recalculada antes da virada','Procede se a dimensão for igual'],1,'Um índice, um modelo.'),
  explica:'Vetores de modelos diferentes vivem em espaços diferentes. <b>Dimensão diferente</b> falha alto; <b>mesma dimensão</b> falha calado. Migração: coluna nova (<code>vector(dim)</code>), backfill em lotes com o modelo novo, índice novo (<code>CREATE INDEX CONCURRENTLY</code> para não bloquear escrita), virada da consulta e da coluna juntas, remoção da antiga. Grave o nome do modelo junto do vetor e meça recall/qualidade antes da virada. Planeje memória: por um tempo existem dois índices.',
  reteste:Q('Durante a migração, por que a memória importa?',['Não importa','Dois índices coexistem até a virada: o servidor precisa comportar os dois (ou a migração é feita por partes)','Só a dimensão importa'],1,'Planeje o pico, não o fim.'),
  tarefa:{texto:'As consultas já usam o <b>modelo C</b>, mas a base está em A: recall ~3% e zero erros. Mantendo o modelo C, devolva <b>recall@10 ≥ 90%</b> com <b>zero erros</b>.',setup:{mod:2},restricao:c=>(c.mod===2||c.mod===4)&&c.onde===0&&c.filtro===0,
   check:P=>{const m=passada(P);return !!m&&m.rec>=.9&&m.erros===0},dica:'De que modelo são os vetores gravados? O que precisa acontecer com eles e com o índice?',ok:'Base recalculada com o mesmo modelo da consulta e índice novo: consulta e vetores no mesmo espaço.'}},
 {id:'onde',nome:'Postgres × banco vetorial dedicado',curto:'Onde guardar',
  main:Q('100 milhões, HNSW, um servidor com 48 GB de cache. Qual o gargalo?',['CPU','O índice (~337 GB) não cabe na RAM: o grafo vira I/O aleatório','O recall'],1,'Memória, não algoritmo.',
   {setup:{nI:3},rotulo:'100 milhões',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Latência ${msf(m.lat)}.`:'—'}}),
  nar:Q('O que um banco dedicado separado adiciona ao sistema?',['Nada além de velocidade','Cópia assíncrona do dado, risco de item velho/apagado, filtros e permissões duplicados, outro sistema para operar','Transação com o Postgres'],1,'Escala tem preço operacional.'),
  devil:Q('“Banco dedicado é sempre melhor para vetores.” Procede?',['Procede','Não: se cabe no Postgres, ficar lá dá transação, JOIN e filtro com o dado de verdade e um sistema a menos','Procede acima de 1 milhão'],1,'Decida por tamanho do índice, volume, filtros e capacidade de operar.'),
  explica:'<b>Fique no Postgres</b> enquanto o índice cabe no servidor (considere meia precisão, menos dimensões, particionamento, réplicas de leitura): transação, JOIN, filtros e permissões com o dado de origem, um sistema a menos. <b>Vá para um dedicado</b> (ou distribua) quando o índice ou o volume não cabem; aceite cópia assíncrona e revalide IDs na origem para não devolver item apagado ou sem permissão.',
  reteste:Q('Num dedicado com cópia assíncrona, como evitar devolver produto já apagado?',['Confiar no TTL','Revalidar os IDs devolvidos no Postgres antes de mostrar','Aumentar o número de nós'],1,'A origem decide o que existe.'),
  tarefa:{texto:'<b>100 milhões</b> de vetores num servidor só: latência de centenas de ms. Chegue a <b>latência ≤ 50 ms</b>, <b>recall@10 ≥ 90%</b>, índice <b>cabendo na RAM</b> e <b>zero itens velhos</b>.',setup:{nI:3},restricao:c=>c.nI===3&&c.filtro===0&&c.mod===0,
   check:P=>{const m=passada(P);return !!m&&m.lat<=50&&m.rec>=.9&&m.cabe&&m.erros+m.velhos===0},dica:'Quanto índice cabe por servidor? E o que a cópia assíncrona deixa passar?',ok:'Índice distribuído até caber na memória de cada nó, e a origem decidindo o que ainda existe: escala sem mostrar dado apagado.'}}],

diagnostico:[
 Q('O que a busca exata garante que o HNSW não garante?',['Menos memória','Recall 100%','Menor latência','Não sei'],1,'',{skill:'exata'}),
 Q('Qual parâmetro do HNSW pode ser mudado por sessão, sem reconstruir?',['m','ef_construction','ef_search','Não sei'],2,'',{skill:'hnsw'}),
 Q('Qual o problema de criar um IVFFlat com a tabela vazia?',['Nenhum','Os centróides não representam os dados','Ele não aceita inserções','Não sei'],1,'',{skill:'ivf'}),
 Q('HNSW com ef_search 40 e filtro que deixa 10% das linhas. Itens devolvidos, em média?',['10','~4','40','Não sei'],1,'',{skill:'filtro'}),
 Q('Trocar o modelo de embedding mantendo a dimensão exige reindexar?',['Não','Sim: recalcular todos os vetores e o índice','Só se mudar a métrica','Não sei'],1,'',{skill:'migracao'})],

final:{pergunta:Q('Palco: 10 milhões, HNSW com m = 4 e ef_search = 10, filtro de categoria (10%), produto interno sobre vetores sem normalizar e consultas já no modelo C com a base em A. Qual combinação devolve 10 itens fiéis dentro de ~60 ms?',['Só subir ef_search','Migrar a base para C, normalizar, e resolver o filtro (ef_search maior ou busca iterativa) com recall na meta','Trocar para busca exata','Banco dedicado com 8 nós'],1,'São quatro causas independentes: espaço errado (modelo), métrica distorcida (norma), pós-filtro (poucos itens) e parâmetros baixos (recall). A exata em 10 milhões passaria de 60 ms sem filtro; com o filtro de 10% ainda compara 1 milhão.',
  {setup:{nI:2,idx:1,m:4,ef:10,filtro:1,op:2,norm:false,mod:2},rotulo:'busca a consertar',tempo:6}),
 tarefa:{texto:'Conserte a busca mantendo o <b>filtro de categoria</b>, o <b>modelo C</b> e o <b>produto interno</b>: <b>10 de 10</b> itens, <b>recall@10 ≥ 90%</b>, <b>latência média ≤ 60 ms</b>, índice cabendo na RAM e <b>zero erros</b>, no Postgres.',
  setup:{nI:2,idx:1,m:4,ef:10,filtro:1,op:2,norm:false,mod:2},
  restricao:c=>c.filtro===1&&c.op===2&&(c.mod===2||c.mod===4)&&c.onde===0&&c.nI===2,
  check:P=>{const m=passada(P);return !!m&&m.ret>=10&&m.rec>=.9&&m.lat<=60&&m.cabe&&m.erros===0},
  dica:'Vá por camadas: os vetores estão no mesmo espaço da consulta? A métrica ordena como o modelo espera? Quantos candidatos sobrevivem ao filtro? O grafo explora o bastante?',
  ok:'Mesmo modelo dos dois lados, norma 1 para o produto interno ordenar como o cosseno, filtro resolvido sem esvaziar o top-10 e HNSW com exploração suficiente: resultado completo e fiel dentro do orçamento.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · A busca que mostrava 3 produtos','<p><b>Contexto.</b> Um marketplace fictício filtra a busca semântica pela loja do vendedor. Lojas grandes viam resultados cheios; lojas pequenas viam 2 ou 3 produtos. <b>Causa.</b> HNSW + pós-filtro: lojas pequenas são filtros seletivos. <b>Correção.</b> Para lojas com poucas linhas, B-tree em loja_id + exata; para as grandes, busca iterativa. Métrica nova: itens devolvidos &lt; k por consulta. <b>Aprendizado.</b> Teste o índice com a distribuição real dos filtros.</p>'],
  ['Case 2 · O modelo “compatível”','<p><b>Contexto.</b> Um time trocou o modelo de embedding por outro de mesma dimensão, só no serviço de consulta. Sem erro, sem alerta. <b>Sintoma.</b> Reclamações de “busca aleatória” dias depois. <b>Correção.</b> Coluna com o nome do modelo, verificação na consulta, migração com backfill e virada coordenada. <b>Aprendizado.</b> “Sem erro” não é evidência de compatibilidade.</p>'],
  ['Case 3 · O IVFFlat da migration inicial','<p><b>Contexto.</b> O índice foi criado na primeira migration, antes de qualquer dado. Em produção, recall baixo mesmo com probes alto. <b>Correção.</b> Recriar o índice depois da carga e agendar reconstrução quando a tabela muda de perfil (ou trocar por HNSW, que não treina). <b>Aprendizado.</b> IVFFlat aprende com os dados do momento do build.</p>'],
  ['Case 4 · O banco dedicado que mostrava produto removido','<p><b>Contexto.</b> Para escalar, os vetores foram para um cluster dedicado alimentado por CDC. <b>Sintoma.</b> Produtos removidos por moderação apareciam por alguns minutos. <b>Correção.</b> Revalidar IDs (existência e permissão) no Postgres antes de responder, e métrica de atraso da cópia. <b>Aprendizado.</b> A origem decide o que existe; o índice só sugere.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Não medir recall','“Parece funcionar” até um cliente reclamar','Recall@k contra a exata numa amostra fixa, com filtros reais'],
   ['ef_search baixo “para ganhar ms”','Recall cai sem erro','Menor ef_search que atinge a meta, medido'],
   ['IVFFlat com probes = 1','Recall ~36% (ilustrativo)','probes ≈ √lists como ponto de partida, depois medir'],
   ['IVFFlat criado vazio','Recall ruim e listas desbalanceadas','Criar depois da carga; reconstruir quando o perfil muda'],
   ['Pós-filtro seletivo','Menos que k itens','Iterativa, parcial, ou B-tree + exata'],
   ['Operador ≠ opclass','Plano em seq scan, latência alta','Mesmo operador do índice; conferir com EXPLAIN'],
   ['Modelo trocado sem reindexar','Erro de dimensão ou ranking sem sentido','Coluna nova, backfill, índice novo, virada coordenada']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['ef_search maior','Recall','Latência por consulta'],['m / ef_construction maiores','Grafo melhor, recall','Memória e tempo de build'],['probes maior','Recall','Latência (mais listas comparadas)'],['Busca iterativa','Top-k completo com filtro','Latência variável, teto de varredura'],['Banco dedicado','Escala horizontal','Cópia assíncrona, operação, sem transação com a origem']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'HNSW ou IVFFlat para 5 milhões de vetores que chegam continuamente?',partes:[['Resposta.','HNSW: não precisa de treino, absorve inserções sem perder a representatividade dos centróides e tem melhor curva recall × latência. Custo: memória e build mais lento. IVFFlat exigiria reconstruções conforme a distribuição muda.'],['Armadilha.','Responder só pela velocidade da consulta, sem falar de memória, build e treino.','mid']]},
   {q:'Como você sabe que o índice vetorial está bom?',partes:[['Resposta.','Uma amostra fixa de consultas reais (com os filtros reais), gabarito pela busca exata (enable_indexscan off), recall@k e latência p95 por configuração, monitorados ao longo do tempo.']]},
   {q:'Quando você tiraria os vetores do Postgres?',partes:[['Resposta.','Quando o índice não cabe num servidor mesmo reduzindo (dimensão, meia precisão, particionamento) ou o volume de consultas pede distribuição, e o time pode operar mais um sistema. Junto: pipeline de cópia, revalidação na origem, métrica de atraso.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: me dê dois vetores não normalizados e eu calculo as três distâncias à mão.','Falhas: liste o que você olharia quando a busca filtrada devolve poucos itens.','Arquiteto: planeje a migração de modelo de embedding de uma tabela de 20 milhões de linhas sem downtime.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Busca exata · recall@k · tipo vector · operadores <code>&lt;-&gt;</code>, <code>&lt;=&gt;</code>, <code>&lt;#&gt;</code>'],['Dependentes','HNSW (m, ef_construction, ef_search) · IVFFlat (lists, probes, treino) · opclass · normalização'],['Avançados','Pós-filtro e busca iterativa · índice parcial · migração de modelo · memória do índice · Postgres × dedicado'],['Labs relacionados','Embeddings (antes) · Performance de banco (EXPLAIN, B-tree) · RAG · Reranking (2º estágio)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['ANN','Busca aproximada de vizinhos mais próximos'],['recall@k','Fração dos k vizinhos exatos devolvidos pelo índice'],['HNSW','Grafo navegável em camadas'],['m','Máximo de ligações por nó por camada (HNSW)'],['ef_construction','Fila de candidatos no build (HNSW)'],['ef_search','Fila de candidatos na consulta (HNSW)'],['IVFFlat','Listas por k-means com busca exata dentro das listas abertas'],['lists / probes','Número de listas / listas abertas na consulta'],['opclass','Classe de operadores que define a distância que o índice acelera'],['Pós-filtro','WHERE aplicado depois dos candidatos do índice'],['Busca iterativa','pgvector 0.8+: continua varrendo o índice até completar o LIMIT']]},
 {tipo:'lista',titulo:'Referências',itens:['pgvector, README oficial (github.com/pgvector/pgvector): operadores, HNSW, IVFFlat, filtragem, busca iterativa (0.8.0), halfvec (0.7.0). Consultado em dezembro de 2026; confira a versão instalada.','Malkov e Yashunin, “Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs” (arXiv:1603.09320).','Documentação do PostgreSQL: EXPLAIN, enable_indexscan, CREATE INDEX CONCURRENTLY.']}]
};

window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const c=palco.cfg,key=JSON.stringify(c);if(key===prev)return;prev=key;const r=sim(c);const L=[];
  L.push('vetores: '+NVL[c.nI]+(r.nos>1?' em '+r.nos+' nós ('+kfmt(r.Ns)+' por nó)':'')+' · '+r.dim+' dims');
  L.push('só os vetores (float4): '+kfmt(r.Ns)+' × '+r.dim+' × 4 B = '+f1(r.Ns*r.dim*4/1e9)+' GB por nó');
  if(c.idx===1)L.push('HNSW (simulação): + '+c.m+' × 2 × 8 B de vizinhos + 40 B por vetor = '+f1(r.gb)+' GB','candidatos visitados ≈ '+Math.round(r.vis||c.ef)+' (ef_search = '+c.ef+')');
  if(c.idx===2)L.push('IVFFlat: lists = '+r.lists+' (linhas/1000 até 1 mi; √linhas acima) · índice '+f1(r.gb)+' GB','vetores comparados ≈ '+kfmt(r.lists)+' centróides + '+kfmt(Math.round(r.cand))+' das listas abertas (probes = '+c.probes+')');
  if(c.idx===0)L.push('exata: compara '+kfmt(Math.round(r.Ns*r.sel))+' vetores por consulta');
  L.push('cache por nó: 48 GB (ilustrativo) → '+(c.idx===0?'sem índice vetorial':r.cabe?'cabe':'NÃO cabe: latência ×30'));
  if(c.filtro&&c.onde===0&&c.idx>0)L.push('filtro '+SELL[c.filtro]+': '+(c.iter?'busca iterativa até completar 10':'~'+(c.idx===1?c.ef:kfmt(Math.round(r.cand)))+' candidatos × '+(r.sel*100)+'% = '+r.ret+' itens'));
  out.replaceChildren(codeBlock(L.join('\n')))};
 box.append(H('h3',null,'A conta da configuração atual'),H('p','muted','Fórmulas didáticas do palco; ordens de grandeza, não benchmark.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
