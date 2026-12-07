/* Tema: Reranking e cross-encoders. Simulação didática e determinística: 8 consultas fictícias com gabarito graduado; latências ilustrativas; não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const NS=[5,10,20,50,100];
const RER=['nenhum','cross-encoder','LLM pontual','LLM listwise'];
const RERC=['desligado','cross-encoder','LLM pontual','LLM listwise'];
const RERS=['','CE','LLM','LLM'];
const fms=v=>v>=1000?(v/1000).toFixed(1).replace('.',',')+' s':v+' ms';
const f2=v=>v.toFixed(2).replace('.',',');
const f3=v=>v.toFixed(3).replace('.',',');

/* ---------- conjunto de avaliação fictício (base de conhecimento de uma loja de bicicletas inventada) ----------
   docs: [posição no 1º estágio (bi-encoder), grau ou tipo, corta?]
   grau 3 = responde por completo · 2 = responde em parte · 1 = relacionado · 0 = irrelevante
   'H' / 'h' = negativo difícil (parece responder, não responde): forte / fraco
   corta = o trecho-resposta é partido ao meio quando o chunking é janela fixa */
const D=[
 {id:'q1',curto:'troca',q:'Qual o prazo para trocar uma bike com defeito?',L:1,docs:[[1,3],[2,'h'],[4,1]]},
 {id:'q2',curto:'garantia',q:'O quadro de carbono tem garantia de quanto tempo?',L:1.5,docs:[[1,'H'],[2,1],[3,'h'],[6,3]]},
 {id:'q3',curto:'freio',q:'Como sangrar o freio hidráulico?',L:2,docs:[[1,'h'],[3,1],[14,3,1]]},
 {id:'q4',curto:'entrega',q:'Vocês entregam no mesmo dia?',L:1,docs:[[1,'h'],[3,3]]},
 {id:'q5',curto:'aluguel',q:'Dá para alugar por hora no fim de semana?',L:1,docs:[[2,'h'],[9,3],[25,2]]},
 {id:'q6',curto:'revisão',q:'A primeira revisão depois da compra é gratuita?',L:1.5,docs:[[2,'H'],[5,1],[38,3,1]]},
 {id:'q7',curto:'aro',q:'Aro 27,5 ou 29 para trilha?',L:1,docs:[[1,'H'],[2,3],[7,2]]},
 {id:'q8',curto:'erro E07',q:'O que significa o erro E07 no motor da e-bike?',L:2,docs:[[1,'h'],[2,'h'],[64,3]]}];

function corpus(q,c){const m={};
 q.docs.forEach(([r,g,corta])=>{if(corta&&!c.chunkOk){m[r]={r,g:1,tipo:'meia'};m[r+1]={r:r+1,g:1,tipo:'meia'}}
  else m[r]={r,g:typeof g==='number'?g:0,tipo:typeof g==='number'?'rel':g}});
 const L=[];for(let r=1;r<=100;r++)L.push(m[r]||{r,g:0,tipo:'0'});return L}
/* cross-encoder (simulado): separa bem relevantes de irrelevantes; erra só para negativos difíceis contra trechos parciais */
const CE={rel3:.9,H:.8,rel2:.7,h:.6,rel1:.4};
const ceS=d=>(d.tipo==='rel'||d.tipo==='meia'?CE['rel'+d.g]:CE[d.tipo]||.1)-d.r*1e-4;
/* LLM pontual (simulado): nota 0..3 por trecho; escala grossa gera empates, desempatados pela ordem do 1º estágio */
const ptS=d=>(d.tipo==='H'?3:d.tipo==='h'?2:d.g)-d.r*1e-4;
const ord=(L,f)=>L.slice().sort((a,b)=>f(b)-f(a));
const nCalls=N=>N<=20?1:Math.ceil((N-20)/10)+1;
/* latências ilustrativas (ms) */
function lat(c,q){const N=NS[c.nI],L=q.L;let r=0;
 if(c.rer===1)r=20+1.5*L*N;
 else if(c.rer===2)r=Math.ceil(N/10)*(200+50*L);
 else if(c.rer===3){const w=Math.min(N,20);r=c.jan?nCalls(N)*(250+10*L*w):250+10*L*N}
 if(c.lento)r*=3;r=Math.round(r);return {rer:r,tot:20+r}}
const dcg=a=>a.reduce((s,g,i)=>s+(Math.pow(2,g)-1)/Math.log2(i+2),0);
function rank(c,q){const L=corpus(q,c),N=NS[c.nI],top=L.slice(0,N),la=lat(c,q);let lista,estado='ok';
 if(c.rer===0)lista=L;
 else if(la.rer>c.tmo){if(c.fb){lista=L;estado='fallback'}else{lista=[];estado='timeout'}}
 else if(c.rer===1)lista=ord(top,ceS);
 else if(c.rer===2)lista=ord(top,ptS);
 else lista=(c.jan||N<=20)?ord(top,ceS):ord(top.slice(0,20),ceS).concat(top.slice(20));
 const topk=lista.slice(0,c.k);
 const ideal=L.map(d=>d.g).filter(g=>g>0).sort((a,b)=>b-a).slice(0,c.k);
 const dc=dcg(topk.map(d=>d.g)),idc=dcg(ideal);
 const p=topk.findIndex(d=>d.g>=2);
 const resp=L.find(d=>d.g>=2);
 return {q,topk,ideal,dcg:dc,idcg:idc,nd:idc?dc/idc:0,mrr:p<0?0:1/(p+1),pk:topk.filter(d=>d.g>=2).length/c.k,
  teto:(c.rer===0?L.slice(0,c.k):top).some(d=>d.g>=2),pos:p,estado,lat:la.tot,latR:la.rer,posResp:resp?resp.r:0}}
const KEYS=['rer','nI','k','tmo','fb','jan','chunkOk','lento'];
const chave=c=>KEYS.map(k=>String(c[k])).join('|');

/* métricas da última passada completa (8 consultas) com a configuração atual */
function passada(P){const h=P.s.hist||[],k=chave(P.cfg),u=h.slice(-8);
 if(u.length<8||u.some(x=>x.key!==k))return null;
 const m=f=>u.reduce((s,x)=>s+f(x.r),0)/8;
 return {nd:m(r=>r.nd),mrr:m(r=>r.mrr),pk:m(r=>r.pk),teto:m(r=>r.teto?1:0),lat:m(r=>r.lat),latMax:Math.max(...u.map(x=>x.r.lat)),
  fb:u.filter(x=>x.r.estado==='fallback').length,semCtx:u.filter(x=>x.r.estado==='timeout').length}}
const medindo=P=>{const h=P.s.hist||[],k=chave(P.cfg);let n=0;for(let i=h.length-1;i>=0&&n<8&&h[i].key===k;i--)n++;return n};
const cnt=(P,f)=>{const m=passada(P);return m?f(m):'… '+medindo(P)+'/8'};
const pctS=v=>Math.round(v*100)+'%';

function consulta(P){const c=P.cfg,s=P.s;const q=D[s.i%8];s.i++;const r=rank(c,q);const key=chave(c);
 const tone=r.estado==='timeout'?'fail':r.pos===0&&r.estado==='ok'?'ok':r.pos>=0?'mid':'fail';
 s.atual=q.id;
 const fim=()=>{s.ult=r;s.hist.push({key,r});if(s.hist.length>40)s.hist.shift();
  P.count('cons');P.win('cons',tone);P.log('consulta',{q:q.id,estado:r.estado,pos:r.pos,nd:+r.nd.toFixed(3)})};
 const fimLLM=()=>{P.send('topk','metr',tone,null);P.send('gab','metr','ok',null,{ring:true,r:4});P.send('topk','llm',r.estado==='timeout'?'blocked':r.pos>=0?'ok':'fail',fim)};
 P.send('perg','bienc','ok',()=>P.send('bienc','idx','ok',()=>P.send('idx','topn',r.teto?'ok':'fail',()=>{
  if(c.rer===0)P.send('topn','rerank','blocked',()=>P.send('rerank','topk',r.pos>=0?'mid':'fail',fimLLM));
  else P.send('topn','rerank','ok',()=>P.send('rerank','topk',r.estado==='timeout'?'fail':r.estado==='fallback'?'mid':r.pos>=0?'ok':'fail',fimLLM,r.estado!=='ok'?{ring:true}:undefined))})))}

const palco={
 nodes:[
  {id:'perg',label:'Pergunta',x:.1,y:.16},{id:'bienc',label:'Bi-encoder',x:.36,y:.16},{id:'idx',label:'Índice',x:.62,y:.16},{id:'chunks',label:'Chunks',x:.88,y:.16},
  {id:'topk',label:'Top-k',x:.1,y:.5},{id:'rerank',label:'Reranker',x:.36,y:.5},{id:'topn',label:'Top-N',x:.62,y:.5},
  {id:'llm',label:'LLM',x:.1,y:.84},{id:'metr',label:'Métricas',x:.36,y:.84},{id:'gab',label:'Gabarito',x:.62,y:.84}],
 edges:[{from:'perg',to:'bienc'},{from:'bienc',to:'idx'},{from:'chunks',to:'idx'},{from:'idx',to:'topn'},{from:'topn',to:'rerank'},{from:'rerank',to:'topk'},
  {from:'topk',to:'metr'},{from:'gab',to:'metr',dash:true},{from:'topk',to:'llm'}],
 defaults:{rer:0,nI:2,k:3,tmo:2000,fb:true,jan:false,chunkOk:true,lento:false},
 controls:[
  {type:'range',key:'rer',label:'Reranker',min:0,max:3,fmt:v=>RER[v]},
  {type:'range',key:'nI',label:'Candidatos do 1º estágio (N)',min:0,max:4,fmt:v=>'N = '+NS[v]},
  {type:'range',key:'k',label:'Trechos enviados ao LLM (k)',min:1,max:10,fmt:v=>'k = '+v},
  {type:'range',key:'tmo',label:'Timeout do reranker',min:100,max:3000,step:50,fmt:v=>v+' ms'},
  {type:'toggle',key:'fb',label:'No timeout',onTxt:'usa a ordem do 1º estágio',offTxt:'segue sem contexto'},
  {type:'toggle',key:'jan',label:'Listwise em janelas deslizantes'},
  {type:'toggle',key:'chunkOk',label:'Chunking',onTxt:'por seção',offTxt:'janela fixa (corta)'},
  {type:'toggle',key:'lento',label:'Reranker degradado (3× mais lento)'}],
 presets:[
  {label:'Só bi-encoder',cfg:{rer:0}},
  {label:'Cross-encoder, N = 50',cfg:{rer:1,nI:3}},
  {label:'N pequeno (5)',cfg:{rer:1,nI:0}},
  {label:'LLM listwise, N = 50',cfg:{rer:3,nI:3}},
  {label:'Reranker degradado',cfg:{rer:1,nI:3,lento:true,tmo:200,fb:false}},
  {label:'Chunking que corta',cfg:{rer:1,nI:4,chunkOk:false}}],
 counters:[
  {key:'cons',label:'Consultas'},
  {key:'tetoC',label:'Resposta no top-N',get:P=>cnt(P,m=>pctS(m.teto)),dep:['cons']},
  {key:'ndC',label:'nDCG@k',get:P=>cnt(P,m=>f3(m.nd)),dep:['cons']},
  {key:'mrrC',label:'MRR@k',get:P=>cnt(P,m=>f3(m.mrr)),dep:['cons']},
  {key:'pkC',label:'P@k',get:P=>cnt(P,m=>f3(m.pk)),dep:['cons']},
  {key:'latC',label:'Latência média',get:P=>cnt(P,m=>Math.round(m.lat)+' ms'+(m.fb+m.semCtx?' · '+(m.fb+m.semCtx)+' t/o':'')),dep:['cons']}],
 windows:[{key:'cons',label:'Últimas consultas',size:8}],
 legend:[['ok','resposta em 1º no top-k'],['mid','resposta no top-k, mais abaixo · ou fallback'],['fail','resposta fora do top-k · ou sem contexto'],['mute','etapa desligada']],
 configNome:'busca.yml (simulação, latências ilustrativas)',
 init(){return {i:0,hist:[],ult:null,atual:null}},
 tick(P){P.every('q',1.3,()=>consulta(P));P.every('ing',5,()=>P.send('chunks','idx',P.cfg.chunkOk?'ok':'mid'))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult,m=passada(P);const N=NS[c.nI];
  const q=D.find(x=>x.id===s.atual);
  P.node('perg',{st:'on',sub:q?q.id+' · '+q.curto:'8 consultas'});
  P.node('bienc',{st:'on',sub:'vetor · 20 ms'});
  P.node('chunks',{st:c.chunkOk?'on':'alert',sub:c.chunkOk?'por seção':'janela fixa'});
  P.node('idx',{st:'on',sub:'100 candidatos'});
  P.node('topn',{st:c.rer===0?'idle':!u?'idle':u.teto?'on':'alert',sub:c.rer===0?'não usado':'N='+N+(u?(u.teto?' · tem':' · faltou'):'')});
  const lr=u?u.latR:0;
  P.node('rerank',{st:c.rer===0?'off':!u?'idle':u.estado==='timeout'?'alert':u.estado==='fallback'?'mid':c.lento?'mid':'on',
   sub:c.rer===0?'desligado':!u?RERC[c.rer]:(u.estado!=='ok'?'t/o ':RERS[c.rer]+' ')+fms(lr)});
  P.node('topk',{st:!u?'idle':u.pos===0?'on':u.pos>0?'mid':'alert',sub:'k='+c.k+(u?u.pos===0?' · em 1º':u.pos>0?' · em '+(u.pos+1)+'º':' · fora':'')});
  P.node('gab',{st:'on',sub:'graus 0 a 3'});
  P.node('metr',{st:!m?'idle':m.mrr>=.85?'on':m.mrr>=.6?'mid':'alert',sub:m?'nDCG '+f2(m.nd):'medindo '+medindo(P)+'/8'});
  P.node('llm',{st:!u?'idle':u.estado==='timeout'?'alert':u.pos>=0?'on':'alert',sub:!u?'—':u.estado==='timeout'?'sem contexto':u.pos>=0?'tem resposta':'sem resposta'})},
 configText(c){const N=NS[c.nI],L=['# pipeline de busca (simulação; latências ilustrativas)',
  'primeiro_estagio:','  tipo: bi-encoder        # vetor da pergunta x vetores pré-calculados','  candidatos_N: '+(c.rer===0?'não usado (top-k sai direto daqui)':N)];
  L.push('reranker:');
  if(c.rer===0)L.push('  tipo: nenhum');
  else{L.push('  tipo: '+RER[c.rer]);
   if(c.rer===1)L.push('  avalia: '+N+' pares (pergunta, trecho) por consulta');
   if(c.rer===2)L.push('  avalia: '+N+' chamadas, nota 0..3 por trecho (lotes de 10 em paralelo)');
   if(c.rer===3)L.push(c.jan&&N>20?'  janelas: 20 itens, passo 10, de trás para frente ('+nCalls(N)+' chamadas em sequência)':'  janelas: '+(N>20?'não (1 chamada com '+N+' itens)':'1 chamada com '+N+' itens'));
   L.push('  timeout_ms: '+c.tmo,'  no_timeout: '+(c.fb?'usar ordem do 1º estágio (fallback)':'seguir sem contexto'));
   if(c.lento)L.push('  # incidente: reranker 3x mais lento')}
  L.push('contexto_k: '+c.k,'chunking: '+(c.chunkOk?'por seção (um trecho = uma regra completa)':'janela fixa (pode cortar a regra no meio)'),
   'avaliacao:','  consultas: 8 (gabarito com graus 0..3)','  metricas: [nDCG@'+c.k+', MRR@'+c.k+', P@'+c.k+', resposta_no_top_N]','  relevante_para_MRR_e_P: grau >= 2');
  return L.join('\n')},
 leitura(P){const c=P.cfg,u=P.s.ult,m=passada(P),t=[];if(!u)return 'Aguardando a primeira consulta…';
  const q=u.q;
  t.push(`<b>${q.id}</b> “${q.q}”: no 1º estágio, a resposta completa ${u.posResp?'estava na posição <b>'+u.posResp+'</b>':'não existe como trecho (chunking cortou)'}.`);
  if(c.rer===0)t.push(`Sem reranker, o top-${c.k} é o do bi-encoder.`);
  else if(u.estado==='timeout')t.push(`O reranker levou ${u.latR} ms (&gt; ${c.tmo}): <b>sem fallback, a consulta seguiu sem contexto</b>.`);
  else if(u.estado==='fallback')t.push(`O reranker levou ${u.latR} ms (&gt; ${c.tmo}): fallback para a ordem do 1º estágio.`);
  else t.push(u.teto?`Estava entre os N = ${NS[c.nI]}; o ${RER[c.rer]} reordenou em ${u.latR} ms.`:`<b>Não estava entre os N = ${NS[c.nI]}</b>: nenhum reranker recupera o que não recebeu.`);
  t.push(u.pos>=0?`Primeiro trecho relevante no top-${c.k}: posição ${u.pos+1} (RR = ${f3(1/(u.pos+1))}).`:`Nenhum trecho com grau ≥ 2 no top-${c.k}.`);
  if(m)t.push(`Passada completa: nDCG@${c.k} ${f3(m.nd)}, MRR ${f3(m.mrr)}, P@${c.k} ${f3(m.pk)}, resposta no top-N ${pctS(m.teto)}, latência média ${Math.round(m.lat)} ms (máx. ${m.latMax}).`);
  else t.push(`Medindo a configuração atual: ${medindo(P)}/8 consultas.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_PIPE=`# PSEUDOCÓDIGO (não é API de biblioteca nenhuma)
def buscar(pergunta, N=50, k=3, timeout_ms=200):
    q_vec = bi_encoder.embed(pergunta)            # 1 chamada, rápida
    candidatos = indice.top(q_vec, N)             # ordem do 1º estágio
    try:
        pares = [(pergunta, c.texto) for c in candidatos]
        notas = cross_encoder.score(pares, timeout_ms=timeout_ms)
        ordenados = [c for _, c in sorted(zip(notas, candidatos),
                                          key=lambda x: -x[0])]
    except Timeout:
        ordenados = candidatos                    # fallback: degrada, não quebra
        metricas.incr("rerank.fallback")
    return ordenados[:k]`;
const CODE_MET=`import math

def dcg(graus):
    # ganho exponencial (2^g - 1) e desconto log2(posição + 1)
    return sum((2**g - 1) / math.log2(i + 2) for i, g in enumerate(graus))

def ndcg_at_k(graus_ranking, graus_gabarito, k):
    ideal = sorted(graus_gabarito, reverse=True)[:k]
    idcg = dcg(ideal)
    return dcg(graus_ranking[:k]) / idcg if idcg else 0.0

def rr_at_k(graus_ranking, k, limiar=2):
    for i, g in enumerate(graus_ranking[:k]):
        if g >= limiar:
            return 1 / (i + 1)
    return 0.0

def precision_at_k(graus_ranking, k, limiar=2):
    return sum(g >= limiar for g in graus_ranking[:k]) / k

# consulta q2 (fictícia): o gabarito tem um trecho grau 3 e um grau 1
print(round(ndcg_at_k([0, 1, 0], [3, 1], 3), 3))   # bi-encoder: 0.083
print(round(ndcg_at_k([3, 0, 0], [3, 1], 3), 3))   # reranqueado: 0.917
print(rr_at_k([0, 1, 0], 3), rr_at_k([3, 0, 0], 3))  # 0.0 1.0`;
const CODE_LIST=`# PSEUDOCÓDIGO: LLM como reranker listwise, com validação da saída
PROMPT = """Ordene os trechos pela utilidade para responder a pergunta.
Responda só com os identificadores, do mais útil ao menos útil, ex.: [3] > [1] > [2].
Pergunta: {pergunta}
{trechos_numerados}"""

def rerank_listwise(pergunta, candidatos):
    saida = llm.gerar(PROMPT.format(...), temperatura=0)
    ids = extrair_ids(saida)                      # "[3] > [1]" -> [3, 1]
    ids = [i for i in dict.fromkeys(ids) if 1 <= i <= len(candidatos)]
    faltando = [i for i in range(1, len(candidatos) + 1) if i not in ids]
    return [candidatos[i - 1] for i in ids + faltando]   # nunca perde candidato`;

const CON=[
 ['Bi-encoder','Codifica pergunta e trecho <b>separadamente</b> em vetores e compara por similaridade (cosseno ou produto interno).','Os vetores dos trechos são calculados uma vez, na indexação; na consulta só a pergunta é codificada e um índice vetorial acha os vizinhos. Por isso escala para milhões de trechos. O custo: pergunta e trecho nunca “se veem”; o vetor do trecho precisa resumir tudo antes de saber o que vão perguntar.','Comparar duas pessoas pela ficha resumida de cada uma.','“Prazo de troca” e “prazo de entrega” ficam vizinhos no espaço vetorial: o bi-encoder põe os dois no topo.'],
 ['Cross-encoder','Recebe <b>pergunta e trecho juntos</b> numa mesma entrada e devolve uma nota de relevância para o par.','Como o transformer atende aos tokens da pergunta e do trecho ao mesmo tempo, ele capta negação, condição e qual entidade está sendo perguntada. Não há vetor reaproveitável: cada par custa uma passada do modelo na hora da consulta. Por isso não serve para varrer o índice inteiro, só para reordenar poucos candidatos.','Ler a pergunta e o documento lado a lado antes de dar a nota.','Distingue “troca em 7 dias” de “entrega em 7 dias” porque lê “troca” e “entrega” no contexto da pergunta.'],
 ['Dois estágios','Recuperar <b>N</b> candidatos com o método barato e reordenar com o caro para ficar com <b>k</b>.','O 1º estágio busca <b>recall</b> (a resposta precisa estar entre os N); o 2º busca <b>precisão no topo</b>. O teto do sistema é a fração de consultas cuja resposta está no top-N: o reranker não cria o que não recebeu.','Peneira grossa e peneira fina.','N = 50 do índice vetorial, cross-encoder, k = 3 para o LLM.'],
 ['nDCG@k','Ganho acumulado descontado, normalizado pelo melhor ranking possível.','DCG@k = Σ (2<sup>g</sup> − 1) / log<sub>2</sub>(i + 1) para i = 1..k, com g = grau do trecho na posição i. nDCG = DCG / IDCG, onde IDCG é o DCG do gabarito ordenado. Usa graus (não só certo/errado) e pune relevante em posição baixa. Há uma variante com ganho g (linear); diga qual usa.','Nota de prova que vale mais se a resposta boa vem primeiro.','Resposta grau 3 em 1º: ganho 7/1; em 2º: 7/1,585 = 4,42.'],
 ['MRR@k','Média, sobre as consultas, de 1/posição do primeiro trecho relevante no top-k (0 se não houver).','Só olha o primeiro acerto. Bom quando o LLM precisa de um trecho que responda; cego para o segundo trecho útil. Defina o limiar de “relevante” (aqui, grau ≥ 2).','Quão cedo aparece a primeira resposta certa.','Primeiro relevante em 2º lugar: RR = 0,5.'],
 ['P@k','Fração dos k trechos que são relevantes.','Mede ruído no contexto. Tem teto: se a consulta só tem 1 trecho relevante, P@3 máximo é 1/3. Compare sempre com o máximo possível, não com 1,0.','Quantos dos k pratos servidos eram o que você pediu.','k = 10 com 1 relevante: P@10 = 0,1 mesmo com o acerto em 1º.']];

window.TEMA={
id:'ia-reranking',titulo:'Reranking e cross-encoders',curto:'Reranking',alvo:4,
premissa:'Nível assumido: dev que já fez o lab “Embeddings” (bi-encoder, similaridade, índice vetorial) e o lab “RAG” (chunking, top-k, contexto) e conhece hit@k e MRR do lab “Evals”. Aqui o recorte é o segundo estágio: reordenar candidatos e medir se isso ajuda. A base de conhecimento (loja de bicicletas), as consultas, os graus e as latências são fictícios e ilustrativos; o palco não chama modelo nenhum e não recomenda modelo ou serviço.',
palco,
inicio:{titulo:'Recuperar muito e barato, depois ordenar bem e caro',
 lead:'O bi-encoder do RAG compara vetores calculados separadamente: rápido, escala para milhões de trechos, mas confunde “prazo de troca” com “prazo de entrega”. Um cross-encoder lê pergunta e trecho juntos e acerta mais, só que custa uma passada de modelo por par. A arquitetura em dois estágios junta os dois: o bi-encoder traz N candidatos, o reranker escolhe os k que vão para o LLM. A engenharia está em escolher N, medir o ganho com números conferíveis e reconhecer quando o problema não é ordem.',
 pontos:[['Por que existe','No RAG, o LLM só vê o top-k. Se o trecho certo está na posição 6 e k = 3, a resposta sai errada mesmo com a busca “funcionando”. Reranking melhora a <b>ordem</b> dos candidatos.'],
  ['O teto','O reranker só reordena o que recebeu. Se a resposta não está entre os N candidatos, nenhum reranker resolve: o contador “Resposta no top-N” é o limite superior.'],
  ['O preço','Cada candidato a mais é um par a avaliar: latência e custo crescem com N. Escolher N é trocar recall por tempo, com timeout e fallback para quando o reranker atrasa.'],
  ['LLM como reranker','Dá para pedir a um LLM que dê nota (pontual) ou ordene a lista (listwise). É flexível, mas caro por consulta, sensível à posição na lista e pode devolver saída inconsistente.'],
  ['O palco','Pergunta → Bi-encoder → Índice → Top-N → Reranker → Top-k → LLM. O Gabarito (8 consultas com graus 0 a 3) alimenta as Métricas: nDCG, MRR e P@k calculados a cada passada.']]},
labIntro:'Escolha o reranker, N, k e o timeout. Cada passada roda as 8 consultas do gabarito e recalcula as métricas. Abaixo, a conta de nDCG, MRR e P@k da última consulta, termo a termo.',

context:[
 {titulo:'Só o bi-encoder: a resposta está lá, mas abaixo do corte',cfg:{rer:0},texto:'Oito perguntas a uma base fictícia de loja de bicicletas. O top-3 do bi-encoder vai direto ao LLM. Em várias consultas a resposta completa está na posição 6, 9, 14: perto, mas fora do que o LLM vê.',olhe:'MRR ≈ 0,23 e a janela cheia de vermelho.',foco:['bienc','topk']},
 {titulo:'Cross-encoder sobre N = 50',cfg:{rer:1,nI:3},texto:'O bi-encoder traz 50 candidatos; o cross-encoder lê cada par (pergunta, trecho) e reordena. A resposta que estava em 6º, 14º ou 38º sobe para 1º.',olhe:'MRR sobe para 0,875 com latência média ilustrativa perto de 140 ms.',foco:['topn','rerank','topk']},
 {titulo:'N pequeno: o reranker não cria o que não recebeu',cfg:{rer:1,nI:0},texto:'Para economizar, alguém reduz N para 5. O reranker continua bom, mas só 3 das 8 respostas chegam até ele.',olhe:'“Resposta no top-N” em 38% e o MRR preso no mesmo valor.',foco:['topn','idx']},
 {titulo:'Reranker lento, sem fallback',cfg:{rer:1,nI:3,lento:true,tmo:200,fb:false},texto:'Um incidente deixa o reranker 3× mais lento. Com timeout de 200 ms e sem fallback, toda consulta estoura e segue para o LLM <b>sem contexto</b>. Melhor seria entregar a ordem do 1º estágio.',olhe:'o Reranker em alerta, o LLM “sem contexto” e as métricas em zero.',foco:['rerank','llm']},
 {titulo:'Quando o problema é o chunking',cfg:{rer:1,nI:4,chunkOk:false},texto:'Com janela fixa, a regra da revisão gratuita e a do freio foram cortadas ao meio. Nenhum trecho responde sozinho. N = 100 e cross-encoder não ajudam: não há o que subir.',olhe:'MRR parado em 0,75 com N máximo; o Chunks em alerta.',foco:['chunks','idx']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../embeddings/">Embeddings</a> (bi-encoder, similaridade, índice) e <a href="../rag/">RAG</a> (chunking, top-k). Ajuda ter feito <a href="../evals/">Evals</a> (dataset, hit@k, MRR). <b>Este lab não ensina</b> busca lexical e fusão de rankings (é o tema da busca híbrida), treino ou fine-tuning de rerankers, nem escolha de modelo ou fornecedor. <b>Propriedade a preservar:</b> o trecho que responde chega ao LLM no topo do contexto, dentro do orçamento de latência, e você prova isso com métricas num gabarito, não com impressão.</p>'],
  ['Bi-encoder × cross-encoder, em uma frase cada','<p><b>Bi-encoder:</b> f(pergunta) e g(trecho) viram vetores independentes; a nota é a similaridade entre eles. Trechos são pré-calculados; a consulta custa uma codificação + uma busca no índice.</p><p><b>Cross-encoder:</b> h(pergunta, trecho) lê os dois numa entrada só e devolve uma nota. Nada é pré-calculável; a consulta custa N passadas de modelo (em lote). Mais preciso porque a atenção cruza os tokens da pergunta com os do trecho.</p><p>Meio-termo: modelos de <b>interação tardia</b> guardam um vetor por token do trecho e comparam token a token na consulta; ganham precisão sobre o bi-encoder pagando armazenamento.</p>'],
  ['Por que dois estágios e não só o caro','<p>Rodar o cross-encoder contra o índice inteiro seria uma passada por trecho da base a cada consulta: inviável com milhares ou milhões de trechos. Rodar só o bi-encoder deixa a ordem fina errada. Dois estágios gastam o modelo caro onde importa: nos N que já são plausíveis.</p>'],
  ['Simplificações do palco','<p>Graus, posições e notas são fixos e fictícios para que as provas sejam determinísticas. O “cross-encoder” simulado erra só diante de negativos difíceis contra trechos parciais; um real erra mais e de forma menos previsível. Latências são <b>ilustrativas</b> (dependem de modelo, hardware, tamanho do trecho e lote). O efeito de posição do LLM listwise é modelado de forma grosseira: só as 20 primeiras posições da entrada são reordenadas numa chamada única.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “Pipeline em dois estágios”.</li><li>Lab: presets, e a conta da última consulta no painel de baixo.</li><li>Passos “Medir o ganho” e “LLM como reranker” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Só o 1º estágio (sem reranker)','O top-k do bi-encoder já acerta no gabarito; orçamento de latência muito apertado; base pequena em que k maior cabe no contexto.','O gabarito mostra a resposta frequentemente entre as posições k+1 e N.','Zero latência e custo extra; aceita a ordem aproximada do vetor.'],
   ['Cross-encoder sobre top-N','A resposta costuma estar no top-N mas fora do top-k; dá para hospedar ou contratar um modelo de reranking; latência de dezenas a centenas de ms é aceitável (ilustrativo).','Resposta fora do top-N (aumentar N ou mudar o 1º estágio resolve antes); N muito grande para o orçamento.','Precisão no topo por custo proporcional a N; mais um componente com timeout, fallback e monitoração.'],
   ['LLM como reranker (pontual ou listwise)','Poucos candidatos, critério de relevância difícil de capturar (instruções de domínio), volume baixo, ou ainda não há reranker dedicado.','Volume alto ou latência apertada; N grande sem janelas; saída sem validação.','Flexível via prompt; caro por consulta, sensível à ordem de entrada, empates na escala de notas e saída que precisa ser validada.'],
   ['Corrigir o 1º estágio ou o chunking','A resposta não está no top-N (termo exato, código, sigla) ou nenhum trecho responde sozinho.','O top-N já contém a resposta: o problema é ordem.','Reindexar e reavaliar custa mais esforço, mas eleva o teto; reranker nenhum faz isso.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Resposta fora do top-N','<p><b>Como acontece:</b> N pequeno demais, ou consultas que o bi-encoder não captura (código de erro, número de pedido, sigla). <b>Impacto:</b> o reranker gasta tempo e não muda o resultado. <b>Detecção:</b> medir “resposta no top-N” separado das métricas no top-k; se esse teto é baixo, o gargalo é o 1º estágio. <b>Recuperação:</b> aumentar N até o ponto em que a curva de recall achata, busca lexical/híbrida para termos exatos, revisar chunking.</p>'],
   ['Reranker lento ou fora do ar','<p>Sem timeout, a latência do reranker vira a latência da resposta. Com timeout e sem fallback, a consulta segue sem contexto. <b>Mitigação:</b> timeout dentro do orçamento, fallback para a ordem do 1º estágio (degrada a qualidade, não a disponibilidade), N adaptativo sob carga, métrica e alerta da taxa de fallback.</p>'],
   ['LLM como reranker: posição, custo e inconsistência','<p>Listwise numa chamada só tende a favorecer o que já vem no topo da entrada e a ignorar itens fundos; a mitigação é janela deslizante (várias chamadas em sequência, mais latência). Pontual com escala grossa (0–3) gera empates que caem de volta na ordem do 1º estágio. A saída pode omitir, repetir ou inventar identificadores: valide e complete com os faltantes. Custo cresce com N × tamanho do trecho.</p>'],
   ['Custo operacional','<p>Mais um modelo no caminho crítico: versão fixada, aquecimento, lote, timeout e capacidade. Mudou o reranker, o chunking ou o 1º estágio: rode de novo o gabarito e compare nDCG/MRR/P@k <b>e</b> latência por consulta, não só a média. Monitore taxa de fallback e latência p95 do reranker.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual mudança tem mais chance de melhorar o que chega ao LLM? Pense antes de abrir.',itens:[
   ['No gabarito, a resposta está no top-50 em 95% das consultas, mas só no top-3 em 50%.','Cross-encoder sobre top-50','O teto é alto e o problema é ordem: é exatamente o que o reranker resolve.'],
   ['Consultas com código de peça (“KX-220”) quase nunca têm a resposta no top-100 do vetor.','Corrigir o 1º estágio (busca lexical/híbrida)','Resposta fora do top-N: reranker não vê o trecho.'],
   ['Ferramenta interna, 30 consultas por dia, critério de relevância cheio de regras do domínio, sem reranker disponível.','LLM como reranker, com N pequeno e saída validada','Volume baixo tolera custo e latência; o prompt carrega o critério.'],
   ['O trecho certo sobe para 1º, mas o LLM responde pela metade: a regra estava dividida em dois chunks.','Corrigir o chunking','Ordem já está boa; nenhum trecho responde sozinho.'],
   ['Autocomplete de busca com orçamento de 30 ms por tecla (ilustrativo).','Só o 1º estágio','Não cabe uma passada de modelo por candidato nesse orçamento.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'As contas, conferidas',head:['Caso','Conta','Resultado'],rows:[
  ['Graus no top-3: [0, 3, 1]; gabarito [3, 1]','DCG = 0 + 7/log<sub>2</sub>3 + 1/log<sub>2</sub>4 = 4,416 + 0,500; IDCG = 7/1 + 1/log<sub>2</sub>3 = 7 + 0,631','nDCG@3 = 4,916 / 7,631 = <b>0,644</b>'],
  ['Mesmo caso, MRR e P@3 (relevante = grau ≥ 2)','primeiro grau ≥ 2 na posição 2; 1 relevante em 3','RR = <b>0,5</b>; P@3 = <b>0,333</b>'],
  ['q2 antes: [0, 1, 0]; depois: [3, 0, 0]','antes: DCG = 1/log<sub>2</sub>3 = 0,631 sobre IDCG 7,631; depois: 7/7,631','<b>0,083</b> → <b>0,917</b>'],
  ['Passada sem reranker (palco, k = 3)','RR por consulta (q1 a q8): 1, 0, 0, 0,333, 0, 0, 0,5, 0 → soma 1,833 / 8','MRR = <b>0,229</b>'],
  ['Cross-encoder, N = 50, k = 3','RR: 1, 1, 1, 1, 1, 1, 1, 0 (q8 está na posição 64)','MRR = <b>0,875</b>']],nota:'Ganho exponencial 2<sup>g</sup> − 1, desconto log<sub>2</sub>(i + 1). Valores conferidos por script (Python) contra a simulação do palco.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Reranker × busca híbrida','Híbrida muda <b>quem entra</b> no top-N (junta lexical e vetor); reranker muda <b>a ordem</b> dentro do top-N. Um não substitui o outro.'],
  ['Nota do cross-encoder × probabilidade','A nota serve para ordenar candidatos da mesma consulta. Usá-la como limiar absoluto entre consultas exige calibração no seu gabarito.'],
  ['nDCG alto × resposta presente','nDCG é relativo ao gabarito daquela consulta. Se o chunking cortou a resposta, o “ideal” também piorou e o nDCG pode parecer bom. MRR com limiar de “responde” denuncia.'],
  ['P@k baixo × ranking ruim','Com 1 relevante por consulta, P@3 máximo é 0,333. Compare com o máximo possível.']]}],

passosCfg:{rer:1,nI:3},
passos:[
 {titulo:'Pipeline em dois estágios',intro:'Uma consulta, do vetor da pergunta ao contexto do LLM.',passos:fl([
  ['Codificar a pergunta','Só a pergunta passa pelo bi-encoder na hora da consulta; os vetores dos trechos foram calculados na indexação.',null],
  ['Trazer N candidatos','O índice vetorial devolve os N mais similares. Aqui o objetivo é <b>recall</b>: a resposta precisa estar entre eles.',null],
  ['Reordenar com o cross-encoder','Cada par (pergunta, trecho) recebe uma nota; os N são ordenados por ela. Custo proporcional a N.',CODE_PIPE],
  ['Cortar para k','Os k primeiros vão para o prompt. k pequeno reduz ruído e tokens; k grande aumenta a chance de incluir a resposta quando a ordem é ruim.',null],
  ['Proteger a latência','Timeout no reranker e fallback para a ordem do 1º estágio: a consulta degrada, não quebra.',null],
  ['Medir contra o gabarito','A cada mudança, a mesma lista de consultas com graus: nDCG, MRR, P@k e “resposta no top-N”.',null]],
  [{foco:['perg','bienc'],caminho:['perg','bienc']},{foco:['idx','topn'],caminho:['bienc','idx','topn']},{foco:['rerank'],caminho:['topn','rerank']},{foco:['topk','llm'],caminho:['rerank','topk','llm']},{foco:['rerank'],caminho:['rerank','topk'],tipo:'mid'},{foco:['gab','metr'],caminho:['topk','metr']}])},
 {titulo:'Medir o ganho',intro:'Um gabarito pequeno, bem graduado, vale mais que impressão. Contas abaixo conferidas por script.',passos:fl([
  ['Montar o gabarito','Para cada consulta, grau de cada trecho relevante: 3 responde por completo, 2 em parte, 1 relacionado, 0 irrelevante. Dezenas de consultas já mostram diferença; aqui são 8.',null],
  ['Escolher o que conta como acerto','MRR e P@k precisam de um limiar binário (aqui, grau ≥ 2). nDCG usa os graus direto.',null],
  ['Calcular por consulta e tirar a média','Métricas são médias de consultas: olhe também as consultas individuais que pioraram.',CODE_MET],
  ['Separar teto de ordem','“Resposta no top-N” mede o 1º estágio. Se ele é baixo, ganho de reranker é limitado por construção.',null],
  ['Comparar com latência','Toda linha da comparação tem métricas <b>e</b> latência (média e máxima) na mesma passada.',null]],
  [{foco:['gab']},{foco:['gab','metr']},{foco:['metr'],caminho:['topk','metr']},{foco:['topn'],caminho:['idx','topn']},{foco:['rerank','metr']}])},
 {titulo:'LLM como reranker',intro:'Duas formas e os riscos de cada uma.',passos:fl([
  ['Pontual','Uma chamada por candidato: “de 0 a 3, quanto este trecho responde a pergunta?”. Paraleliza bem; a escala grossa gera empates e as notas variam entre chamadas.',null],
  ['Listwise','Uma chamada com a lista numerada: “ordene pelos mais úteis”. Compara candidatos entre si, mas é sensível à posição na entrada e o custo cresce com N × tamanho do trecho.',CODE_LIST],
  ['Janelas deslizantes','Para N grande: ordenar janelas de, por exemplo, 20 itens, de trás para frente, levando os melhores para cima. Mais chamadas em sequência, mais latência.',null],
  ['Validar a saída','IDs repetidos, inexistentes ou faltando acontecem. Remova duplicados, descarte inválidos e complete com os faltantes na ordem original.',null],
  ['Medir como qualquer reranker','Mesmo gabarito, mesmas métricas, mais custo por consulta e variação entre execuções.',null]],
  [{foco:['rerank'],cfg:{rer:2,nI:2}},{foco:['rerank','topn'],cfg:{rer:3,nI:2}},{foco:['rerank'],cfg:{rer:3,nI:3,jan:true,tmo:3000}},{foco:['rerank','topk'],cfg:{rer:3,nI:2}},{foco:['metr','gab'],cfg:{rer:3,nI:2}}])}],

cenarios:[
 Q('Ligando o cross-encoder sobre N = 50 (k = 3), o que acontece com o MRR da passada?',['Fica igual: o top-3 já era bom','Sobe de ~0,23 para ~0,88','Sobe para 1,0 em todas','Cai, porque o cross-encoder é mais lento'],1,
  'Sete das oito respostas estão no top-50 e o reranker as leva para 1º. A q8 (código E07) está na posição 64: fora do alcance.',
  {titulo:'Caminho feliz',situacao:'Cross-encoder sobre 50 candidatos, 3 trechos no contexto.',skill:'estagios',setup:{rer:1,nI:3},antes:{rer:0},rotulo:'cross-encoder, N = 50',
   ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)}; resposta no top-N ${pctS(m.teto)}; latência média ${Math.round(m.lat)} ms (ilustrativa).`:'—'},
   erros:['Esperar MRR 1,0: o reranker não vê o que ficou fora do top-N.','Achar que o cross-encoder substitui o índice.']}),
 Q('Para economizar, N cai para 5. O MRR…',['Sobe: menos ruído para o reranker','Fica perto de 0,375: só 3 das 8 respostas estão no top-5','Fica igual ao de N = 50','Vai a zero'],1,
  'Só q1, q4 e q7 têm a resposta no top-5 do bi-encoder. O reranker é ótimo com o que recebe, mas recebe pouco.',
  {titulo:'N pequeno demais',situacao:'Cross-encoder ligado, N = 5.',skill:'n',setup:{rer:1,nI:0},rotulo:'N = 5',
   ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`Resposta no top-N ${pctS(m.teto)}; MRR ${f3(m.mrr)}.`:'—'},
   erros:['Achar que reranker compensa N baixo.','Olhar só o MRR sem o teto do top-N.']}),
 Q('LLM listwise numa chamada só, N = 50. Comparado ao cross-encoder com o mesmo N, o MRR fica…',['Igual','Pior: na simulação, itens fundos na entrada não sobem','Melhor: LLM entende mais','Zero: estoura o timeout'],1,
  'A q6 tem a resposta na posição 38. Numa chamada única, o modelo simulado só reordena bem o começo da lista: a 38 fica onde estava. Janelas deslizantes resolvem, pagando chamadas em sequência.',
  {titulo:'Efeito de posição no listwise',situacao:'LLM listwise, N = 50, sem janelas.',skill:'llm',setup:{rer:3,nI:3},rotulo:'listwise sem janelas',
   ate:P=>!!passada(P),tempo:22,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)} (cross-encoder no mesmo N: 0,875); latência média ${Math.round(m.lat)} ms.`:'—'},
   erros:['Supor que o LLM lê a lista inteira com a mesma atenção.','Aumentar N esperando ganho.']}),
 Q('LLM pontual (nota 0 a 3 por trecho), N = 20. Por que o MRR fica abaixo do cross-encoder com o mesmo N?',['Porque o LLM é pior em tudo','Empates: negativo difícil e resposta levam nota 3, e o desempate volta à ordem do 1º estágio','Porque estoura o timeout','Não fica abaixo'],1,
  'Na simulação, o trecho que “parece responder” ganha 3 como a resposta. Em empate vence quem vinha antes no 1º estágio. Escala grossa é uma fonte real de inconsistência; escalas maiores ou comparação par a par mitigam.',
  {titulo:'Empates do pontual',situacao:'LLM pontual, N = 20.',skill:'llm',setup:{rer:2,nI:2},rotulo:'LLM pontual',
   ate:P=>!!passada(P),tempo:22,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)} (cross-encoder com N = 20: 0,750).`:'—'},
   erros:['Achar que nota do LLM é estável e contínua.','Esquecer o desempate.']}),
 Q('Reranker 3× mais lento, timeout de 200 ms, sem fallback, N = 50. O que o LLM recebe?',['O top-k reranqueado, só que mais tarde','Nada: toda consulta estoura e segue sem contexto','A ordem do 1º estágio','Metade das consultas com contexto'],1,
  'Com 3× de latência, nenhuma consulta cabe em 200 ms. Sem fallback, o pipeline entrega contexto vazio. Com fallback, entregaria a ordem do bi-encoder; com N menor, voltaria a caber.',
  {titulo:'Reranker degradado',situacao:'Incidente de latência no reranker.',skill:'timeout',setup:{rer:1,nI:3,lento:true,tmo:200,fb:false},rotulo:'reranker lento',
   ate:P=>!!passada(P),tempo:22,resultado:P=>{const m=passada(P);return m?`Sem contexto: ${m.semCtx}/8; MRR ${f3(m.mrr)}.`:'—'},
   erros:['Achar que timeout sozinho protege.','Desligar o reranker de vez em vez de degradar.']}),
 Q('Chunking em janela fixa cortou duas regras ao meio. Com cross-encoder e N = 100, o MRR chega a 1,0?',['Sim, N = 100 traz tudo','Não: fica em 0,75; duas consultas não têm trecho que responda','Sim, se k = 10','Cai a zero'],1,
  'Com N = 100 todas as respostas estariam ao alcance, mas q3 e q6 não têm mais um trecho de grau ≥ 2: só metades de grau 1. Ordem não conserta conteúdo partido.',
  {titulo:'O problema é chunking',situacao:'Janela fixa, cross-encoder, N = 100.',skill:'quando',setup:{rer:1,nI:4,chunkOk:false},rotulo:'chunking que corta',
   ate:P=>!!passada(P),tempo:22,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)}; nDCG ${f3(m.nd)} (parece razoável porque o ideal também piorou).`:'—'},
   erros:['Aumentar N ou trocar de reranker.','Confiar no nDCG quando o gabarito mudou junto com o chunking.']}),
 Q('Cross-encoder, N = 50. Subir k de 3 para 10 faz o quê com P@k e MRR?',['Os dois sobem','P@k cai (de 0,375 para ~0,11); MRR não muda','Os dois caem','P@k sobe, MRR cai'],1,
  'O primeiro relevante continua na mesma posição, então o MRR fica. Mas há só 1 ou 2 relevantes por consulta: 10 trechos trazem 8 ou 9 de ruído para o prompt.',
  {titulo:'k grande',situacao:'Mais trechos no contexto “por garantia”.',skill:'medir',setup:{rer:1,nI:3,k:10},antes:{rer:1,nI:3,k:3},rotulo:'k = 10',
   ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`P@10 ${f3(m.pk)}; MRR ${f3(m.mrr)}; nDCG ${f3(m.nd)}.`:'—'},
   erros:['Achar que mais contexto sempre ajuda.','Comparar P@k com 1,0 em vez do máximo possível.']})],

skills:[
 {id:'estagios',nome:'Bi-encoder × cross-encoder em dois estágios',curto:'Dois estágios',
  main:Q('Só o bi-encoder, k = 3. As respostas de q2, q3 e q5 estão nas posições 6, 14 e 9. O que falta ao pipeline?',['Um índice maior','Um 2º estágio que reordene os candidatos lendo pergunta e trecho juntos','Um k menor','Normalizar os vetores'],1,'A resposta está perto, mas fora do top-k: problema de ordem.',
   {setup:{rer:0},rotulo:'só bi-encoder',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)}.`:'—'}}),
  nar:Q('Por que o cross-encoder costuma ordenar melhor que o bi-encoder?',['Porque usa vetores maiores','Porque lê pergunta e trecho na mesma entrada, e a atenção cruza os dois','Porque é treinado com mais dados'],1,'No bi-encoder, o vetor do trecho é calculado sem saber a pergunta.'),
  devil:Q('“Então troque o bi-encoder pelo cross-encoder no índice inteiro.” Viável?',['Sim, é mais preciso','Não: seria uma passada de modelo por trecho da base a cada consulta; nada é pré-calculável','Sim, com cache'],1,'O cross-encoder só cabe sobre poucos candidatos.'),
  explica:'<b>Bi-encoder</b>: pergunta e trecho viram vetores separados; os dos trechos são pré-calculados; comparar é barato e escala. <b>Cross-encoder</b>: lê o par junto e dá uma nota; mais preciso, mas custa uma passada por par na consulta. <b>Dois estágios</b>: o barato traz N candidatos (recall), o caro reordena para k (precisão no topo).',
  reteste:Q('Qual etapa pode ser pré-calculada na indexação?',['A nota do cross-encoder','O vetor de cada trecho do bi-encoder','As duas'],1,'A nota do cross-encoder depende da pergunta.'),
  tarefa:{texto:'Hoje o top-3 sai direto do bi-encoder. Leve o <b>MRR@3 a ≥ 0,7</b> mantendo <b>k ≤ 3</b> e <b>latência média ≤ 300 ms</b> (ilustrativa).',setup:{rer:0},restricao:c=>c.k<=3,
   check:P=>{const m=passada(P);return !!m&&m.mrr>=.7&&m.lat<=300},dica:'Qual etapa falta entre o Top-N e o Top-k? E qual tipo dela cabe nesse orçamento?',ok:'Dois estágios: o bi-encoder traz os candidatos e o cross-encoder põe a resposta em 1º, dentro do orçamento.'}},
 {id:'n',nome:'Escolher N: recall × latência × custo',curto:'Escolher N',
  main:Q('Cross-encoder com N = 5. O contador “Resposta no top-N” mostra 38%. Qual o MRR máximo possível?',['1,0','0,375: só 3 das 8 respostas chegaram ao reranker','0,5'],1,'MRR ≤ fração de consultas com resposta no top-N.',
   {setup:{rer:1,nI:0},rotulo:'N = 5',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Teto ${pctS(m.teto)}; MRR ${f3(m.mrr)}.`:'—'}}),
  nar:Q('O reranker recebe 5 candidatos e a resposta está em 14º no 1º estágio. O que ele pode fazer?',['Trazer a 14ª','Nada: ela não está entre os candidatos','Pedir mais candidatos sozinho'],1,'Ele só reordena o que recebeu.'),
  devil:Q('“Então N = 100 sempre.” Algum problema?',['Nenhum','Latência e custo crescem com N; e a resposta de algumas consultas pode nem estar no top-100','Só se k for pequeno'],1,'N se escolhe pela curva de recall dentro do orçamento.'),
  explica:'O reranker tem um <b>teto</b>: a fração de consultas cuja resposta está no top-N. Aumentar N sobe o teto até achatar, mas a latência (e o custo) cresce com N. Meça “resposta no top-N” para vários N no gabarito e escolha o menor N que alcança o recall desejado dentro do orçamento. Consultas que só aparecem com N enorme (código, sigla) pedem outro 1º estágio, não N maior.',
  reteste:Q('A q8 (código E07) só aparece na posição 64. Qual a correção mais barata?',['N = 100 para todas as consultas','Melhorar o 1º estágio para termos exatos (busca lexical/híbrida)','Trocar o reranker'],1,'Uma consulta não deve ditar N para todas.'),
  tarefa:{texto:'Com o cross-encoder e N = 5, poucas respostas chegam ao reranker. Faça a <b>resposta estar no top-N em ≥ 7 de 8</b> consultas com <b>latência máxima ≤ 200 ms</b> (ilustrativa).',setup:{rer:1,nI:0},restricao:c=>c.rer===1,
   check:P=>{const m=passada(P);return !!m&&m.teto>=.875&&m.latMax<=200&&m.fb+m.semCtx===0},dica:'Olhe o contador de teto e a latência máxima a cada valor de N. Onde a curva cruza o orçamento?',ok:'Menor N que alcança o recall pedido dentro do orçamento. A 8ª consulta pede outro 1º estágio, não N maior.'}},
 {id:'timeout',nome:'Timeout, fallback e degradação',curto:'Degradação',
  main:Q('Reranker 3× mais lento, timeout de 200 ms, sem fallback. O que o usuário recebe?',['Resposta correta, só mais lenta','Resposta sem contexto: o LLM recebe top-k vazio','Erro 500'],1,'Timeout sem fallback descarta o contexto.',
   {setup:{rer:1,nI:3,lento:true,tmo:200,fb:false},rotulo:'reranker lento',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`Sem contexto: ${m.semCtx}/8.`:'—'}}),
  nar:Q('No timeout, qual o melhor “plano B” já disponível?',['Nenhum contexto','A ordem do 1º estágio, que já foi calculada','Repetir o reranker até dar certo'],1,'Os candidatos já estão na mão: degrade, não quebre.'),
  devil:Q('Com fallback ligado e N = 50, nenhuma consulta fica sem contexto. Problema resolvido?',['Sim','Não: todas caem no fallback e a qualidade volta à do bi-encoder; reduzir N faz o reranker caber de novo','Sim, se o timeout subir para 5 s'],1,'Fallback protege a disponibilidade; qualidade exige caber no orçamento.'),
  explica:'Reranker está no caminho crítico. Defina <b>timeout</b> dentro do orçamento e <b>fallback</b> para a ordem do 1º estágio. Sob degradação, <b>reduzir N</b> devolve o reranker ao orçamento com perda menor que o fallback total. Monitore a taxa de fallback: se ela sobe, a qualidade caiu mesmo sem erro.',
  reteste:Q('Onde aparece primeiro uma degradação silenciosa do reranker com fallback?',['Nos logs de erro','Na taxa de fallback e na latência p95 do reranker','Nunca aparece'],1,'Fallback não é erro: precisa de métrica própria.'),
  tarefa:{texto:'Incidente: reranker <b>3× mais lento</b>; o timeout fica em <b>≤ 200 ms</b>. Hoje toda consulta segue sem contexto. Faça <b>nenhuma consulta ficar sem contexto</b> e o <b>nDCG@3 voltar a ≥ 0,55</b>.',setup:{rer:1,nI:3,lento:true,tmo:200,fb:false},restricao:c=>c.lento&&c.tmo<=200&&c.k<=3&&c.rer===1,
   check:P=>{const m=passada(P);return !!m&&m.semCtx===0&&m.nd>=.55},dica:'Ligar o plano B tira o vazio, mas a qualidade? O que faz o reranker voltar a caber em 200 ms?',ok:'Nenhuma consulta sem contexto e o reranker de volta ao orçamento com N menor. O fallback fica como rede para o próximo pico.'}},
 {id:'llm',nome:'LLM como reranker: pontual × listwise',curto:'LLM reranker',
  main:Q('LLM listwise numa chamada, N = 50. A resposta da q6 estava em 38º. Onde ela fica?',['Em 1º','Onde estava: na simulação, itens fundos na entrada não são promovidos','Some da lista'],1,'Sensibilidade à posição na entrada.',
   {setup:{rer:3,nI:3},rotulo:'listwise sem janelas',ate:P=>!!passada(P),tempo:18,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)}.`:'—'}}),
  nar:Q('O que as janelas deslizantes fazem no listwise?',['Paralelizam tudo numa chamada','Ordenam pedaços da lista de trás para frente, levando os melhores para cima, em chamadas sequenciais','Reduzem N'],1,'Cada janela vê poucos itens; o melhor sobe de janela em janela.'),
  devil:Q('“LLM pontual é mais simples: uma nota por trecho e pronto.” Qual o risco principal visto no palco?',['Nenhum','Empates na escala 0–3 e notas instáveis; o desempate volta à ordem do 1º estágio','Ele não paraleliza'],1,'Escala grossa = muitos empates.'),
  explica:'<b>Pontual</b>: uma chamada por candidato com nota; paraleliza, mas a escala grossa empata e as notas variam. <b>Listwise</b>: uma chamada ordena a lista; compara candidatos entre si, mas é sensível à posição e cresce com N × tamanho. <b>Janelas deslizantes</b> resolvem a posição pagando chamadas em sequência. Em todos: valide a saída e meça no mesmo gabarito, com latência.',
  reteste:Q('A saída do listwise veio “[3] > [3] > [9]” para 5 candidatos. O que fazer?',['Usar como está','Remover duplicado, descartar o inexistente e completar com os faltantes na ordem original','Repetir até vir certo'],1,'Nunca perca candidatos por saída malformada.'),
  tarefa:{texto:'Use um <b>LLM como reranker</b> (pontual ou listwise) e chegue a <b>nDCG@3 ≥ 0,8</b>, sem nenhuma consulta caindo no fallback, com timeout até 3.000 ms.',setup:{rer:3,nI:3},restricao:c=>c.rer>=2&&c.k<=3,
   check:P=>{const m=passada(P);return !!m&&m.nd>=.8&&m.fb+m.semCtx===0},dica:'Onde está a resposta que a chamada única não promove? O que faz o modelo enxergá-la, e quanto isso custa em tempo?',ok:'Dois caminhos passam: listwise com janelas deslizantes (traz itens fundos para cima, em chamadas sequenciais) ou pontual com N = 100 no limite do timeout (empates seguram o MRR abaixo do listwise). Compare a latência com a do cross-encoder no mesmo N: o LLM pagou muito mais tempo pela mesma qualidade (ilustrativo).'}},
 {id:'medir',nome:'Medir com nDCG, MRR e P@k',curto:'Medir',
  main:Q('Top-3 com graus [0, 3, 1] e gabarito com graus [3, 1]. Qual o nDCG@3 (ganho 2<sup>g</sup> − 1)?',['1,000','0,644','0,500','0,917'],1,'DCG = 7/log<sub>2</sub>3 + 1/log<sub>2</sub>4 = 4,916; IDCG = 7 + 1/log<sub>2</sub>3 = 7,631; 4,916/7,631 = 0,644.',
   {setup:{rer:1,nI:3},rotulo:'contas no painel do Lab',tempo:6}),
  nar:Q('No mesmo ranking [0, 3, 1], com relevante = grau ≥ 2, qual o RR?',['1','0,5','0,333'],1,'Primeiro relevante na posição 2: 1/2.'),
  devil:Q('“P@10 = 0,11 é péssimo, o reranker não funciona.” Com 1 ou 2 relevantes por consulta, procede?',['Procede','Não: o máximo possível é ~0,13; o problema é k grande, não o reranker','Procede se MRR for baixo'],1,'P@k tem teto dado pelo número de relevantes.'),
  explica:'<b>nDCG@k</b> usa graus e desconto por posição, normalizado pelo melhor ranking possível. <b>MRR@k</b> é a média de 1/posição do primeiro relevante. <b>P@k</b> é a fração relevante do top-k e tem teto quando há poucos relevantes. Fixe o limiar de “relevante”, a variante de ganho e k; calcule por consulta e tire a média; confira as contas com script.',
  reteste:Q('Ranking [3, 0, 0] para gabarito [3, 1]. nDCG@3?',['1,000','0,917','0,644'],1,'DCG = 7; IDCG = 7,631; 7/7,631 = 0,917.'),
  tarefa:{texto:'O contexto leva <b>10 trechos</b> “por garantia”. Reduza o ruído: <b>P@k ≥ 0,35</b> mantendo <b>MRR ≥ 0,85</b> e <b>nDCG ≥ 0,8</b>, com pelo menos 2 trechos no contexto.',setup:{rer:1,nI:3,k:10},restricao:c=>c.k>=2,
   check:P=>{const m=passada(P);return !!m&&m.pk>=.35&&m.mrr>=.85&&m.nd>=.8},dica:'Qual das três métricas depende de k mesmo quando a ordem não muda?',ok:'Com a ordem boa, k pequeno corta ruído sem perder a resposta: MRR igual, P@k bem maior.'}},
 {id:'quando',nome:'Reconhecer quando reranking não ajuda',curto:'Quando não',
  main:Q('Chunking em janela fixa, cross-encoder, N = 100. O MRR para em 0,75. Por quê?',['N ainda pequeno','Duas regras foram cortadas ao meio: não há trecho que responda sozinho','O cross-encoder é ruim'],1,'Ordem não conserta conteúdo partido.',
   {setup:{rer:1,nI:4,chunkOk:false},rotulo:'chunking que corta',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`MRR ${f3(m.mrr)}.`:'—'}}),
  nar:Q('Na q6 com janela fixa, quais graus existem no gabarito?',['Um trecho grau 3','Só metades de grau 1','Nenhum trecho'],1,'A resposta virou duas metades parciais.'),
  devil:Q('“O nDCG está em 0,86, então está bom.” Procede?',['Procede','Não: o gabarito por trecho piorou junto (o ideal também é ruim); o MRR com limiar de “responde” mostra o buraco','Procede se P@k for alto'],1,'nDCG é relativo ao melhor possível daquela consulta.'),
  explica:'Reranking só ajuda quando a resposta <b>existe como trecho</b> e <b>está no top-N</b> mas fora do top-k. Se o chunking partiu a resposta, ou o 1º estágio não traz o trecho, mexa no chunking ou no 1º estágio. Sinais: “resposta no top-N” baixo; MRR travado mesmo com N máximo; trecho certo em 1º e resposta incompleta.',
  reteste:Q('O trecho certo já aparece em 1º em 95% das consultas. Vale pôr reranker?',['Sim, sempre','Provavelmente não: o ganho possível é pequeno e a latência é certa','Só com LLM'],1,'Meça o espaço de ganho antes de comprar o componente.'),
  tarefa:{texto:'Cross-encoder com N = 100 e o MRR não passa de 0,75. Leve o <b>MRR@3 a ≥ 0,85</b>.',setup:{rer:1,nI:4,chunkOk:false},
   check:P=>{const m=passada(P);return !!m&&m.mrr>=.85},dica:'N máximo e o melhor reranker já estão ligados. O que acontece antes do índice?',ok:'Com cada regra num trecho inteiro, o reranker volta a ter o que promover.'}}],

diagnostico:[
 Q('Qual dos dois pode ter os vetores dos trechos calculados antes da consulta?',['Cross-encoder','Bi-encoder','Os dois','Não sei'],1,'',{skill:'estagios'}),
 Q('A resposta não está entre os N candidatos. Um reranker melhor resolve?',['Sim','Não','Só se k for maior','Não sei'],1,'',{skill:'n'}),
 Q('Ranking [0, 1, 0] com relevante = grau ≥ 2. Qual o RR?',['1','0,5','0','Não sei'],2,'',{skill:'medir'}),
 Q('Reranker estourou o timeout. O melhor comportamento padrão é…',['Responder sem contexto','Usar a ordem do 1º estágio','Repetir até dar certo','Não sei'],1,'',{skill:'timeout'}),
 Q('Pedir a um LLM para ordenar 50 trechos numa chamada tem qual risco?',['Nenhum','Sensibilidade à posição na lista e custo alto','Ele não aceita listas','Não sei'],1,'',{skill:'llm'})],

final:{pergunta:Q('Palco: chunking em janela fixa, sem reranker, N = 5, k = 8, timeout de 150 ms sem fallback. O que precisa mudar para o contexto ter a resposta em 1º, com pouco ruído, dentro de ~300 ms?',['Só ligar o cross-encoder','Chunking por seção, cross-encoder com N que cubra a maioria das respostas, k pequeno e timeout que caiba esse N (ou fallback)','Só aumentar N para 100','LLM listwise com k = 8'],1,'Cada problema tem uma causa diferente: conteúdo partido (chunking), ordem (reranker), teto (N), ruído (k) e o reranker estourando o timeout. Sem todos, alguma métrica fica abaixo.',
  {setup:{rer:0,nI:0,k:8,chunkOk:false,tmo:150,fb:false},rotulo:'pipeline a consertar',tempo:6}),
 tarefa:{texto:'Conserte o pipeline: na passada completa, <b>nDCG@k ≥ 0,85</b>, <b>MRR ≥ 0,85</b>, <b>P@k ≥ 0,35</b>, <b>nenhuma consulta sem contexto nem em fallback</b> e <b>latência média ≤ 300 ms</b> (ilustrativa).',
  setup:{rer:0,nI:0,k:8,chunkOk:false,tmo:150,fb:false},
  check:P=>{const m=passada(P);return !!m&&m.nd>=.85&&m.mrr>=.85&&m.pk>=.35&&m.fb+m.semCtx===0&&m.lat<=300},
  dica:'Vá por camadas: o trecho existe? Ele está entre os candidatos? Ele sobe para o topo dentro do tempo? Quantos trechos vão para o prompt?',
  ok:'Chunking que preserva a regra, N que cobre as respostas, cross-encoder que cabe no timeout e k pequeno: resposta em 1º, pouco ruído, dentro do orçamento.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · O reranker que não mexeu na métrica','<p><b>Contexto.</b> Um time adicionou cross-encoder ao RAG de um manual técnico. O MRR ficou igual. <b>Investigação.</b> Mediram “resposta no top-N”: 40% com N = 10. A maioria das perguntas citava códigos de peça, que o bi-encoder não captura. <b>Correção.</b> Busca lexical no 1º estágio e N = 50; o reranker passou a ter o que promover. <b>Aprendizado.</b> Meça o teto antes do reranker.</p>'],
  ['Case 2 · A latência que dobrou na Black Friday','<p><b>Contexto.</b> Sob carga, o serviço de reranking ficou lento; sem timeout, a latência da resposta seguiu junto. <b>Correção.</b> Timeout dentro do orçamento, fallback para a ordem do 1º estágio, N reduzido sob carga e alerta na taxa de fallback. <b>Aprendizado.</b> Fallback protege a disponibilidade; a taxa de fallback mostra a qualidade perdida.</p>'],
  ['Case 3 · O LLM que ordenava diferente a cada execução','<p><b>Contexto.</b> Reranking listwise com LLM num assistente interno. Em revisão, a mesma consulta trazia ordens diferentes e às vezes perdia um candidato. <b>Correção.</b> Temperatura baixa, validação da permutação (sem repetidos, sem inexistentes, completar faltantes), janelas para N grande e avaliação com várias execuções por consulta. <b>Aprendizado.</b> Saída de LLM é dado não confiável até ser validada.</p>'],
  ['Case 4 · nDCG subiu, usuários reclamaram','<p><b>Contexto.</b> Mudança de chunking e reranker no mesmo PR; o nDCG subiu. <b>Problema.</b> O gabarito foi refeito sobre os novos chunks; respostas partidas viraram “ideal” de grau baixo. <b>Correção.</b> Gabarito por <b>resposta</b> (o trecho tem a regra inteira?), uma mudança por vez. <b>Aprendizado.</b> Métrica relativa ao gabarito só compara pipelines com o mesmo gabarito.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Reranker sobre N pequeno','MRR preso no teto','Medir recall no top-N e subir N até achatar'],
   ['Sem timeout/fallback','Latência da resposta acompanha o reranker; ou contexto vazio','Timeout + ordem do 1º estágio + alerta de fallback'],
   ['k grande “por garantia”','P@k baixo, prompt caro, resposta diluída','k pequeno quando a ordem é boa'],
   ['LLM listwise com N grande numa chamada','Itens fundos nunca sobem','Janelas deslizantes ou N menor'],
   ['Saída do LLM sem validação','Candidatos somem ou repetem','Validar permutação e completar faltantes'],
   ['Comparar pipelines com gabaritos diferentes','Métrica sobe, qualidade cai','Mesmo gabarito, uma mudança por vez']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['N maior','Teto mais alto','Latência e custo lineares em N'],['k maior','Mais chance de incluir a resposta com ordem ruim','Ruído e tokens no prompt'],['Cross-encoder','Ordem precisa no topo','Componente extra no caminho crítico'],['LLM reranker','Critério via prompt','Custo, posição, inconsistência'],['Janelas deslizantes','Promove itens fundos','Chamadas em sequência']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Por que não usar só o cross-encoder na busca?',partes:[['Resposta.','Ele não gera vetor reaproveitável: cada par custa uma passada na consulta. Contra a base inteira, o custo é proporcional ao número de trechos. Por isso fica no 2º estágio, sobre N candidatos.'],['Armadilha.','Dizer só que “é lento” sem explicar por que não dá para pré-calcular.','mid']]},
   {q:'Como você decide N?',partes:[['Resposta.','No gabarito, meço a fração de consultas com resposta no top-N para vários N e a latência do reranker em cada um; escolho o menor N em que a curva achata dentro do orçamento. Consultas que só aparecem com N enorme indicam problema no 1º estágio.']]},
   {q:'Como provar, num PR, que o reranker melhorou?',partes:[['Resposta.','Mesmo gabarito antes e depois: nDCG@k, MRR@k, P@k e resposta no top-N, mais latência média e máxima; olhar as consultas que pioraram, não só a média.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: calcule à mão o nDCG@3 de um ranking que eu der e compare com o script.','Falhas: liste o que você olharia quando o reranker não mexe na métrica.','Arquiteto: desenhe um pipeline de dois estágios com timeout, fallback e N adaptativo sob carga.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Bi-encoder · cross-encoder · candidatos (N) · contexto (k)'],['Dependentes','Teto do top-N · nDCG/MRR/P@k · timeout e fallback · LLM pontual e listwise'],['Avançados','Janelas deslizantes · validação da saída · N adaptativo · gabarito por resposta · interação tardia'],['Labs relacionados','Embeddings e RAG (antes) · Evals (métricas e dataset) · Busca híbrida (1º estágio)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Bi-encoder','Codifica pergunta e trecho separadamente; compara vetores.'],['Cross-encoder','Lê pergunta e trecho juntos; devolve nota do par.'],['Top-N','Candidatos do 1º estágio.'],['Top-k','Trechos que vão para o prompt.'],['Grau','Relevância graduada no gabarito (0 a 3 aqui).'],['Negativo difícil','Trecho que parece responder e não responde.'],['Fallback','Ordem do 1º estágio quando o reranker não responde a tempo.']]},
 {tipo:'lista',titulo:'Referências',itens:['Reimers e Gurevych, “Sentence-BERT” (2019): bi-encoder e comparação com cross-encoder','Nogueira e Cho, “Passage Re-ranking with BERT” (2019): cross-encoder como 2º estágio','Khattab e Zaharia, “ColBERT” (2020): interação tardia','Järvelin e Kekäläinen, “Cumulated gain-based evaluation of IR techniques” (2002): DCG/nDCG','Sun et al., “Is ChatGPT Good at Search?” (2023): LLM como reranker listwise com janelas deslizantes']}]
};

/* ---------- Lab livre: a conta da última consulta, termo a termo ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const u=palco.s.ult,c=palco.cfg;const key=u?palco.s.hist.length+'|'+JSON.stringify(c):'0';if(key===prev)return;prev=key;
  if(!u){out.replaceChildren(H('p','muted','Aguardando a primeira consulta.'));return}
  const L=['consulta '+u.q.id+' · k = '+u.topk.length+' · ganho 2^g - 1 · desconto log2(i + 1)','pos  1º estágio  grau  termo'];
  u.topk.forEach((d,i)=>L.push(String(i+1).padEnd(5)+('#'+d.r).padEnd(12)+String(d.g).padEnd(6)+((Math.pow(2,d.g)-1)+'/'+Math.log2(i+2).toFixed(3)+' = '+((Math.pow(2,d.g)-1)/Math.log2(i+2)).toFixed(3))));
  if(!u.topk.length)L.push('(sem contexto: o reranker estourou o timeout sem fallback)');
  L.push('','DCG  = '+u.dcg.toFixed(3),'IDCG = '+u.idcg.toFixed(3)+'   (gabarito ideal: ['+u.ideal.join(', ')+'])','nDCG@'+c.k+' = '+u.nd.toFixed(3),
   'RR   = '+(u.pos>=0?'1/'+(u.pos+1)+' = '+u.mrr.toFixed(3):'0 (nenhum grau >= 2 no top-k)'),'P@'+c.k+'  = '+u.topk.filter(d=>d.g>=2).length+'/'+c.k+' = '+u.pk.toFixed(3));
  out.replaceChildren(H('p',null,`<b>${u.q.id}</b>: “${u.q.q}”`),codeBlock(L.join('\n')))};
 box.append(H('h3',null,'A conta da última consulta'),H('p','muted','Base fictícia; graus do gabarito fixos. Mesma fórmula do script em Passos.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
