/* Tema: GraphRAG e grafos de conhecimento. Simulação didática e determinística: acervo, empresas, custos e tokens são fictícios/ilustrativos; não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const fk=n=>n>=1000?(n/1000).toFixed(1).replace('.',',').replace(',0','')+'k':String(Math.round(n));

/* ---------- modelo do acervo (fictício) ---------- */
const DOCS=[40,400,4000,40000];
const chunks=c=>DOCS[c.acervo]*5;
const PERG=[
 {nome:'pontual',txt:'Qual o prazo de entrega do contrato Aurora–Brisa?'},
 {nome:'multi-salto',txt:'Quais fornecedores dos clientes da Aurora Têxtil estão com auditoria vencida?'},
 {nome:'global',txt:'Quais são os temas de risco que se repetem no acervo?'}];
const MODO=['trechos (top-5)','local','global','Cypher'];
const RESOL=['nenhuma','aliases + revisão','só nome parecido'];
const ATUAL=['nenhuma','só o grafo','grafo + comunidades afetadas','reconstruir tudo'];
const TEMAS=['auditoria vencida','atraso de entrega','fornecedor único','reajuste cambial'];
const verdadeMS=c=>c.novo?['Tinta Sol','Pack Sul','Embala Já']:['Tinta Sol','Pack Sul'];
const verdadeG=c=>c.novo?TEMAS.concat('falta de embalagem'):TEMAS.slice();
const grafoNovo=c=>!c.novo||c.atual>=1;
const comunNovo=c=>!c.novo||c.atual>=2;

/* travessia Aurora -> clientes -> fornecedores com auditoria vencida, no grafo como ele está */
function travessia(c,cypher){const s=['Tinta Sol'],por=[];
 if(c.resol===0)por.push('“Varejo Cume” (contrato) e “Grupo Cume” (relatório de compras) ficaram em nós separados: Pack Sul não aparece');
 else if(cypher&&!c.esquema)por.push('a extração livre gravou “Grupo Cume COMPRA_DE Pack Sul”; o padrão FORNECE_PARA não casa: Pack Sul não aparece');
 else s.push('Pack Sul');
 if(c.novo){if(c.atual===0)por.push('o grafo não tem o documento novo: Embala Já fica de fora');
  else if(c.resol===0)por.push('o doc novo cita “Embala Já Ltda.”, que virou um nó solto, sem ligação com a Rede Duna');
  else s.push('Embala Já')}
 if(c.resol===2){s.push('Química Delta');por.push('“Loja Brisa” foi fundida com “Brisa Química” (nomes parecidos): entrou a Química Delta, fornecedora de outra empresa')}
 return {s,por}}

function compara(a,v){if(a.some(x=>!v.includes(x)))return 'fail';return v.every(x=>a.includes(x))?'ok':'mid'}

function tokens(c){const m=c.modo;if(m===0)return 2000;if(m===1)return [0,1500,4000,16000][c.saltos];
 if(m===2)return Math.max(4,Math.round(chunks(c)/100))*300;return 300}
function idxBase(c){if(c.modo===0)return 0;const ch=chunks(c);return ch+(c.resol===1?Math.round(ch*.1):0)+(c.modo===2?Math.ceil(ch/20):0)}
function idxUpd(c){if(!c.novo||c.modo===0)return 0;return [0,7,19,idxBase(c)][c.atual]}

function responde(c){const p=c.perg,m=c.modo;let achou,verd,causa;
 if(p===0){verd=['30 dias'];
  if(m===0){achou=['30 dias'];causa='o trecho da cláusula de entrega do contrato Aurora–Brisa traz o prazo'}
  else if(m===1){achou=['30 dias'];causa='a entidade Aurora leva ao trecho ligado do contrato; funcionou, mas o grafo não ajudou em nada aqui'}
  else if(m===2){achou=[];causa='o resumo da comunidade diz “contratos de fornecimento têxtil”, sem prazo de cláusula'}
  else{achou=[];causa='o grafo guarda a relação Aurora → Brisa, não o texto da cláusula: falta o trecho'}}
 else if(p===1){verd=verdadeMS(c);
  if(m===0){achou=['Tinta Sol','Pack Sul','Sol Tintas','Química Delta'].concat(c.novo?['Embala Já']:[]);causa='os 5 trechos mais parecidos são os contratos da Aurora e a lista de auditorias de todo o acervo; nenhum trecho liga cliente a fornecedor, e o modelo listou toda auditoria vencida'}
  else if(m===2){achou=[];causa='o resumo da comunidade fala de “fornecedores com auditoria pendente”, sem nomes nem ligação com a Aurora'}
  else if(m===1&&c.saltos<2){achou=[];causa='1 salto a partir da Aurora chega aos clientes, não aos fornecedores deles'}
  else{const t=travessia(c,m===3);achou=t.s;causa=t.por.length?t.por.join('; '):(m===3?'consulta exata: Aurora → clientes ← fornecedores, filtrando auditoria vencida':'vizinhança de 2 saltos da Aurora + trechos ligados às auditorias')}}
 else{verd=verdadeG(c);
  if(m===2){achou=comunNovo(c)?verd.slice():TEMAS.slice();causa=comunNovo(c)?'map-reduce sobre os resumos de comunidades: cada resumo contribui com seus temas':'os resumos das comunidades foram escritos antes do doc novo: “falta de embalagem” não está em nenhum'}
  else if(m===0){achou=TEMAS.slice(0,2);causa='5 trechos são uma amostra do acervo: cobrem 2 temas'}
  else if(m===1){achou=['auditoria vencida'];causa='a pergunta não cita entidade; a vizinhança escolhida (auditorias) cobre 1 tema'}
  else{achou=[];causa='Cypher conta e percorre relações; “tema” não é campo do grafo'}}
 return {tone:compara(achou,verd),achou,verd,causa}}

function pergunta(P){const c=P.cfg,s=P.s;s.n++;
 const r=responde(c);const rec=Object.assign({n:s.n,perg:c.perg,modo:c.modo,tok:tokens(c),base:idxBase(c),upd:idxUpd(c)},r);
 const fim=()=>{s.ult=rec;s.hist.push(rec);if(s.hist.length>30)s.hist.shift();
  P.count('resp');P.count(r.tone==='ok'?'ok':r.tone==='mid'?'falt':'erro');P.win('resp',r.tone);
  P.log('resp',{n:rec.n,perg:PERG[c.perg].nome,modo:MODO[c.modo],tone:r.tone})};
 const fecha=()=>P.send('ctx','llm',r.tone,fim);
 P.send('perg','busca','ok',()=>{
  if(c.modo===0)P.path(['busca','trechos','ctx'],'ok',fecha);
  else if(c.modo===1){P.send('trechos','ctx','ok');P.path(['busca','grafo','ctx'],c.resol===1&&grafoNovo(c)?'ok':'mid',fecha)}
  else if(c.modo===2)P.path(['busca','comun','ctx'],comunNovo(c)?'ok':'mid',fecha);
  else P.path(['busca','grafo','ctx'],c.esquema&&c.resol===1?'ok':'mid',fecha)})}

function indexa(P){const c=P.cfg;if(c.modo===0)return;
 const ring=c.novo&&c.atual>=1;
 P.send('acervo','extr',c.esquema?'ok':'mid',()=>P.send('extr','resol',['mid','ok','fail'][c.resol],()=>
  P.send('resol','grafo',grafoNovo(c)?'ok':'mid',()=>{if(c.modo===2)P.send('grafo','comun',comunNovo(c)?'ok':'mid')})),{ring})}

const ult=(P,n)=>(P.s.hist||[]).slice(-n);
const todosOk=(P,n,f)=>{const h=ult(P,n);return h.length>=n&&h.every(r=>r.tone==='ok'&&(!f||f(r)))};
const tomTxt={ok:'completa',mid:'incompleta',fail:'com erro'};

const palco={
 nodes:[
  {id:'acervo',label:'Acervo',x:.1,y:.16},{id:'extr',label:'Extração',x:.36,y:.16},{id:'resol',label:'Resolução',x:.62,y:.16},{id:'grafo',label:'Grafo',x:.88,y:.16},
  {id:'perg',label:'Pergunta',x:.1,y:.5},{id:'busca',label:'Busca',x:.36,y:.5},{id:'ctx',label:'Contexto',x:.62,y:.5},{id:'comun',label:'Comunidade',x:.88,y:.5},
  {id:'trechos',label:'Trechos',x:.36,y:.84},{id:'llm',label:'LLM',x:.62,y:.84}],
 edges:[{from:'acervo',to:'extr'},{from:'extr',to:'resol'},{from:'resol',to:'grafo'},{from:'grafo',to:'comun',dash:true},
  {from:'perg',to:'busca'},{from:'busca',to:'trechos'},{from:'trechos',to:'ctx'},{from:'busca',to:'grafo'},{from:'grafo',to:'ctx'},
  {from:'busca',to:'comun',bend:-.6},{from:'comun',to:'ctx'},{from:'ctx',to:'llm'}],
 defaults:{perg:0,modo:0,saltos:2,resol:1,esquema:true,novo:false,atual:0,acervo:1},
 controls:[
  {type:'range',key:'perg',label:'Pergunta',min:0,max:2,fmt:v=>PERG[v].nome},
  {type:'range',key:'modo',label:'Estratégia de busca',min:0,max:3,fmt:v=>MODO[v]},
  {type:'range',key:'saltos',label:'Saltos na vizinhança (local)',min:1,max:3},
  {type:'range',key:'resol',label:'Resolução de entidades',min:0,max:2,fmt:v=>RESOL[v]},
  {type:'toggle',key:'esquema',label:'Extração',onTxt:'esquema fixo',offTxt:'livre'},
  {type:'toggle',key:'novo',label:'Chegou documento novo'},
  {type:'range',key:'atual',label:'Atualização do grafo',min:0,max:3,fmt:v=>ATUAL[v]},
  {type:'range',key:'acervo',label:'Tamanho do acervo',min:0,max:3,fmt:v=>fk(DOCS[v])+' docs'}],
 presets:[
  {label:'Multi-salto só com trechos',cfg:{perg:1,modo:0}},
  {label:'Sem resolução de entidades',cfg:{perg:1,modo:1,resol:0}},
  {label:'Resolução por nome parecido',cfg:{perg:1,modo:1,resol:2}},
  {label:'Vizinhança de 3 saltos',cfg:{perg:1,modo:1,saltos:3}},
  {label:'Doc novo, resumos velhos',cfg:{perg:2,modo:2,novo:true,atual:1}},
  {label:'Cypher com extração livre',cfg:{perg:1,modo:3,esquema:false}}],
 counters:[
  {key:'resp',label:'Perguntas'},
  {key:'ok',label:'Completas'},
  {key:'falt',label:'Incompletas',tone:'mid'},
  {key:'erro',label:'Com item errado',tone:'fail'},
  {key:'idxC',label:'Indexação (chamadas LLM)',get:P=>fk(idxBase(P.cfg)+idxUpd(P.cfg)),dep:['resp']},
  {key:'tokC',label:'Contexto/pergunta',get:P=>fk(tokens(P.cfg))+' tok',dep:['resp']}],
 windows:[{key:'resp',label:'Últimas respostas',size:10}],
 legend:[['ok','resposta completa / índice em dia'],['mid','incompleta, duplicata ou índice desatualizado'],['fail','item errado na resposta / fusão errada'],['mute','não usado neste modo']],
 configNome:'pipeline (simulação, números ilustrativos)',
 init(){return {n:0,hist:[],ult:null}},
 tick(P){P.every('perg',2.2,()=>pergunta(P));P.every('idx',3.4,()=>indexa(P))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult,g=c.modo!==0;
  P.node('acervo',{st:'on',sub:fk(DOCS[c.acervo])+' docs'+(c.novo?' +1':'')});
  P.node('extr',{st:!g?'off':c.esquema?'on':'mid',sub:!g?'não usada':c.esquema?'esquema fixo':'livre · 23 tipos'});
  P.node('resol',{st:!g?'off':c.resol===1?'on':'alert',sub:!g?'não usada':['duplicatas','aliases+rev.','funde demais'][c.resol]});
  P.node('grafo',{st:!g?'off':grafoNovo(c)?'on':'alert',sub:!g?'não construído':grafoNovo(c)?'triplas':'sem doc novo'});
  P.node('comun',{st:c.modo!==2?'off':comunNovo(c)?'on':'alert',sub:c.modo!==2?'não usadas':comunNovo(c)?'resumos':'resumos velhos'});
  P.node('perg',{st:'on',sub:PERG[c.perg].nome});
  P.node('busca',{st:'on',sub:c.modo===1?'local · '+c.saltos+' saltos':MODO[c.modo]});
  P.node('trechos',{st:c.modo===0||c.modo===1?'on':'off',sub:c.modo===0?'top-5':c.modo===1?'ligados':'não usados'});
  P.node('ctx',{st:tokens(c)>5000?'alert':'on',sub:fk(tokens(c))+' tokens'});
  P.node('llm',{st:!u?'idle':u.tone==='ok'?'on':u.tone==='mid'?'mid':'alert',sub:u?tomTxt[u.tone]:'—'})},
 configText(c){const L=['# acervo fictício: '+DOCS[c.acervo]+' docs (~'+chunks(c)+' trechos)','pergunta: "'+PERG[c.perg].txt+'"','busca: '+MODO[c.modo]];
  if(c.modo===1)L.push('  saltos: '+c.saltos+'   # vizinhança da entidade + trechos ligados');
  if(c.modo===2)L.push('  # map-reduce sobre resumos de comunidades');
  if(c.modo===3)L.push('  consulta: MATCH (x)-[:FORNECE_PARA]->(c)<-[:FORNECE_PARA]-(f) ...');
  L.push('indice_vetorial: sempre atualizado   # embedding do doc novo é barato');
  if(c.modo===0)L.push('grafo: não construído   # este modo não precisa dele');
  else{L.push('grafo:','  extracao: '+(c.esquema?'esquema fixo [Empresa; FORNECE_PARA, AUDITORIA]':'livre (o LLM inventa o nome da relação)'),'  resolucao_entidades: '+RESOL[c.resol]);
   if(c.modo===2)L.push('  comunidades: detectadas + resumidas por LLM')}
  L.push('documento_novo: '+(c.novo?'sim (auditoria da Embala Já vencida; Duna relata falta de embalagem)':'não'));
  if(c.novo&&c.modo!==0)L.push('atualizacao_grafo: '+ATUAL[c.atual]);
  L.push('# custos e tokens ilustrativos');
  return L.join('\n')},
 leitura(P){const u=P.s.ult;if(!u)return 'Aguardando a primeira pergunta…';
  const t=[`Pergunta ${PERG[u.perg].nome} via <b>${MODO[u.modo]}</b>: resposta <b>${tomTxt[u.tone]}</b>. ${u.causa}.`];
  if(u.perg>0)t.push(`Esperado: ${u.verd.join(', ')}. Veio: ${u.achou.length?u.achou.join(', '):'nada útil'}.`);
  t.push(`Custo ilustrativo: ${fk(u.base+u.upd)} chamadas de LLM para indexar${u.upd?` (${fk(u.upd)} da atualização)`:''}; ${fk(u.tok)} tokens de contexto por pergunta.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_PROMPT=`Extraia entidades e relações do trecho abaixo.
Tipos de entidade permitidos: Empresa.
Tipos de relação permitidos: FORNECE_PARA, AUDITORIA.
Use só o que o trecho afirma. Se não houver relação, devolva listas vazias.
Responda em JSON: {"entidades": [...], "relacoes": [...]}

Trecho (rel-compras-cume, §3):
"O Grupo Cume comprou embalagens da Pack Sul durante todo o semestre."`;
const CODE_TRIPLAS=`{
  "entidades": [
    {"nome": "Grupo Cume", "tipo": "Empresa"},
    {"nome": "Pack Sul", "tipo": "Empresa"}
  ],
  "relacoes": [
    {"origem": "Pack Sul", "tipo": "FORNECE_PARA",
     "destino": "Grupo Cume", "trecho": "rel-compras-cume#3"}
  ]
}`;
const CODE_CHAVE=`import re
import unicodedata

SUFIXOS = {"ltda", "sa", "me", "eireli"}
ALIASES = {"grupo cume": "varejo cume", "fionorte": "fio norte"}  # tabela revisada por gente

def chave(nome: str) -> str:
    s = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]", "", s.replace("/", " "))
    s = " ".join(p for p in s.split() if p not in SUFIXOS)
    return ALIASES.get(s, s)

for n in ["Tinta Sol S.A.", "Fio Norte Ltda.", "FioNorte", "Grupo Cume", "Embala Já Ltda.", "Brisa Química"]:
    print(f"{n:16} -> {chave(n)}")

# Tinta Sol S.A.   -> tinta sol
# Fio Norte Ltda.  -> fio norte
# FioNorte         -> fio norte
# Grupo Cume       -> varejo cume
# Embala Já Ltda.  -> embala ja
# Brisa Química    -> brisa quimica`;
const CODE_LOCAL=`# PSEUDOCÓDIGO (não é API de biblioteca): busca local
entidades = ligar_a_entidades(pergunta)        # "Aurora Têxtil" -> nó aurora-textil
viz = grafo.vizinhanca(entidades, saltos=2)    # nós e relações até 2 saltos
trechos = [t for n in viz.nos for t in n.trechos_de_origem]
contexto = formatar(viz.relacoes, viz.atributos, trechos[:LIMITE])
resposta = llm(pergunta, contexto)`;
const CODE_GLOBAL=`# PSEUDOCÓDIGO: busca global (map-reduce sobre resumos de comunidades)
parciais = []
for resumo in comunidades.resumos(nivel=N):         # map: um pedido por lote de resumos
    parciais.append(llm("Que temas de risco este resumo traz?", resumo))
resposta = llm("Junte, deduplique e ordene os temas:", parciais)   # reduce`;
const CODE_CYPHER=`MATCH (x:Empresa {nome: 'Aurora Têxtil'})-[:FORNECE_PARA]->(c:Empresa)
      <-[:FORNECE_PARA]-(f:Empresa)
WHERE f <> x AND f.auditoria = 'vencida'
RETURN f.nome AS fornecedor, collect(DISTINCT c.nome) AS clientes
ORDER BY fornecedor`;

const CON=[
 ['Tripla','A unidade do grafo: (sujeito, relação, objeto).','“(Pack Sul, FORNECE_PARA, Grupo Cume)”. Entidades viram nós; relações viram arestas com tipo; atributos (ex.: <code>auditoria: vencida</code>) ficam no nó ou viram outra relação. Cada tripla deve guardar de qual trecho veio.','Uma linha numa planilha de quem vende para quem.','Relatório de compras do Grupo Cume → 1 tripla, com o trecho de origem.'],
 ['Grafo de conhecimento','O conjunto de entidades e relações tipadas de um domínio, consultável por caminhos.','Pode ser montado de dados estruturados (ERP, cadastro) ou extraído de texto por LLM. O segundo é o caso do GraphRAG: barato de começar, caro de deixar correto.','Mapa de metrô: as estações são entidades, as linhas são relações.','Aurora → clientes → fornecedores → auditoria.'],
 ['Resolução de entidades','Decidir quais nomes diferentes são a mesma coisa (e quais nomes parecidos não são).','Normalização (acentos, caixa, sufixos como Ltda.), tabela de aliases revisada, identificadores externos (ex.: CNPJ fictício) e revisão humana dos casos duvidosos. Erros nos dois sentidos: duplicata (perde caminho) e fusão errada (cria caminho falso).','Juntar as fichas do mesmo paciente sem misturar dois homônimos.','“Grupo Cume” = “Varejo Cume”; “Loja Brisa” ≠ “Brisa Química”.'],
 ['Busca local','Parte das entidades citadas na pergunta e junta a vizinhança delas (relações, atributos) e os trechos ligados.','O número de saltos controla alcance e custo: 1 salto pode não chegar; 3 saltos podem trazer o grafo inteiro.','Começar pelo nome de alguém na agenda e ligar para os contatos dele.','“Fornecedores dos clientes da Aurora” = 2 saltos.'],
 ['Comunidades e resumos','Grupos de nós densamente ligados, detectados por algoritmo, cada um com um resumo escrito por LLM na indexação.','Na abordagem descrita no artigo de GraphRAG da Microsoft Research (Edge et al., 2024), as comunidades são hierárquicas e os resumos servem de base para perguntas sobre o acervo inteiro.','Sumário por capítulo de um livro que ninguém leu inteiro.','Comunidade “fornecedores de embalagem” → resumo cita atrasos e auditorias.'],
 ['Busca global','Responde perguntas sobre o todo lendo os resumos de comunidades em map-reduce.','Cada resumo gera uma resposta parcial (map); um passo final junta (reduce). Bom para “quais temas”; ruim para detalhe pontual. O custo por pergunta cresce com o número de resumos lidos.','Perguntar a cada chefe de seção e juntar as respostas.','“Quais os temas de risco?”'],
 ['Consulta em banco de grafos','Percorrer o grafo com uma linguagem de consulta (ex.: Cypher) em vez de pedir ao LLM.','Resultado exato e completo <b>dado o grafo</b>: se o esquema está fixo e as entidades resolvidas. Não resume nem interpreta texto.','SQL de um JOIN em vez de pedir para alguém “dar uma olhada”.','MATCH Aurora → clientes ← fornecedores com auditoria vencida.']];

window.TEMA={
id:'ia-graphrag',titulo:'GraphRAG e grafos de conhecimento',curto:'GraphRAG',alvo:4,
premissa:'Nível assumido: dev que já montou um RAG por trechos (lab “RAG ponta a ponta”) e entende embeddings (lab “Embeddings”). Aqui o recorte é o que o RAG por trechos não responde bem e quando um grafo (extraído por LLM ou carregado de sistema) resolve. Empresas, documentos, custos e tokens do palco são fictícios e ilustrativos; a simulação é determinística e não chama modelo. “GraphRAG” é citado como abordagem geral; detalhes de bibliotecas específicas ficam de fora.',
palco,
inicio:{titulo:'Quando a resposta está nas ligações, não nos trechos',
 lead:'O RAG por trechos acha o pedaço de texto mais parecido com a pergunta. Funciona quando a resposta está em um ou dois trechos. Falha em dois tipos de pergunta: as de vários saltos (“quais fornecedores dos clientes da Aurora estão com auditoria vencida?”), em que nenhum trecho liga as pontas, e as globais (“quais temas de risco se repetem no acervo?”), em que a resposta é o acervo inteiro. Um grafo de conhecimento guarda as ligações; o GraphRAG o extrai do texto com um LLM. O preço é alto, e o lab é sobre quando ele se paga.',
 pontos:[['Por que existe','Similaridade não percorre caminhos. A pergunta multi-salto precisa de “Aurora → clientes → fornecedores → auditoria”, e esses fatos estão em documentos diferentes que não se parecem com a pergunta.'],
  ['O que se constrói','Um LLM lê cada trecho e extrai triplas (entidade, relação, entidade). Depois vem o trabalho que decide a qualidade: <b>resolução de entidades</b> (“Grupo Cume” é “Varejo Cume”; “Brisa Química” não é “Loja Brisa”).'],
  ['Duas buscas','<b>Local</b>: vizinhança da entidade citada + trechos ligados. <b>Global</b>: comunidades do grafo resumidas na indexação e lidas em map-reduce. E uma terceira opção sem LLM: <b>consulta Cypher</b> quando o esquema é conhecido.'],
  ['O que custa','Uma chamada de LLM por trecho para extrair, mais resumos de comunidades; atualizar quando chega documento novo é difícil (resolução contra o grafo existente, resumos que envelhecem). Acervo pequeno e perguntas pontuais: não vale.'],
  ['O palco','Linha de cima: indexação (Acervo → Extração → Resolução → Grafo → Comunidades). Linha do meio e de baixo: a pergunta passa pela Busca, que usa Trechos, Grafo ou Comunidades para montar o Contexto do LLM. O LLM mostra se a resposta veio completa, incompleta ou com item errado.']]},
labIntro:'Escolha a pergunta e a estratégia de busca; depois quebre o grafo (resolução, extração livre, doc novo sem atualizar). O arquivo ao lado mostra o pipeline. Abaixo, o que era esperado e o que veio na última resposta.',

context:[
 {titulo:'Pergunta pontual: trechos bastam',cfg:{},texto:'Na distribuidora fictícia do lab, alguém pergunta o prazo de entrega do contrato Aurora–Brisa. O trecho da cláusula responde. Sem grafo: custo de indexação de LLM zero.',olhe:'respostas azuis e “Indexação (chamadas LLM)” em 0.',foco:['busca','trechos']},
 {titulo:'Multi-salto: os trechos não ligam as pontas',cfg:{perg:1},texto:'“Quais fornecedores dos clientes da Aurora estão com auditoria vencida?” Os trechos mais parecidos são os contratos da Aurora e a lista de auditorias do acervo inteiro. Nenhum diz quem fornece para quem. O modelo lista toda auditoria vencida, inclusive de quem não tem nada a ver.',olhe:'respostas vermelhas: item errado na lista.',foco:['trechos','llm']},
 {titulo:'Grafo e busca local',cfg:{perg:1,modo:1},texto:'Na indexação, um LLM extraiu triplas de cada trecho e a resolução juntou os nomes da mesma empresa. A busca parte da Aurora, anda 2 saltos e junta os trechos ligados às auditorias.',olhe:'a linha de cima indexando e as respostas azuis.',foco:['extr','resol','grafo']},
 {titulo:'Sem resolução: o caminho se parte',cfg:{perg:1,modo:1,resol:0},texto:'O contrato diz “Varejo Cume”; o relatório de compras diz “Grupo Cume”. Sem resolução, são dois nós, e a Pack Sul fica pendurada no nó que a Aurora não alcança. A resposta sai incompleta, com cara de completa.',olhe:'Resolução em alerta e respostas violeta.',foco:['resol','grafo']},
 {titulo:'Pergunta global: resumos de comunidades',cfg:{perg:2,modo:2},texto:'“Quais temas de risco se repetem?” não tem entidade de partida. A busca global lê os resumos das comunidades (escritos na indexação) e junta as respostas parciais. Note o contexto por pergunta e as chamadas de indexação.',olhe:'Comunidades aceso e os contadores de custo.',foco:['comun','ctx']},
 {titulo:'Doc novo: o índice envelhece',cfg:{perg:2,modo:2,novo:true,atual:1},texto:'Chega um relatório novo. O índice vetorial só embeda o documento. O grafo foi atualizado, mas os resumos das comunidades não: o tema novo não aparece. Atualizar os resumos das comunidades afetadas (ou reconstruir tudo, bem mais caro) recupera.',olhe:'“resumos velhos” e respostas violeta.',foco:['comun','grafo']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../rag/">RAG ponta a ponta</a> (chunking, retrieval, citação), <a href="../embeddings/">Embeddings</a> (similaridade) e, para a comparação com conhecimento curado, <a href="../llm-wiki/">LLM Wiki</a>. <b>Este lab não ensina</b> chunking, busca híbrida, reranking, administração de banco de grafos nem algoritmos de detecção de comunidade em detalhe. <b>Propriedade a preservar:</b> a resposta multi-salto traz <b>todos</b> os itens que o acervo sustenta e <b>nenhum</b> item sem caminho real no acervo, a um custo que se justifica.</p>'],
  ['Por que similaridade não percorre caminhos','<p>Um retriever vetorial ordena trechos por parecença com a pergunta. “Pack Sul fornece para o Grupo Cume” não se parece com “fornecedores dos clientes da Aurora”: não cita a Aurora. O trecho certo existe, mas não sobe. Aumentar o top-k traz mais ruído, não a ligação.</p><p>Um grafo guarda a ligação explicitamente. A pergunta vira um caminho: Aurora → (FORNECE_PARA) → clientes ← (FORNECE_PARA) ← fornecedores, filtrando auditoria vencida.</p>'],
  ['Por que perguntas globais são outra coisa','<p>“Quais temas se repetem no acervo?” não é sobre um trecho; é sobre todos. Top-5 é uma amostra. A abordagem GraphRAG descrita pela Microsoft Research (Edge et al., 2024) agrupa o grafo em comunidades, resume cada uma na indexação e responde perguntas globais em map-reduce sobre esses resumos. É a parte cara da indexação e a que mais envelhece.</p>'],
  ['O que a simulação simplifica','<p>Respostas são determinísticas (dado o grafo, a busca sempre acha o mesmo). Na prática, extração por LLM varia entre execuções e erra relações; a busca local tem limites de tokens e ranqueamento; comunidades mudam de forma quando o grafo muda. Os custos são ilustrativos: uma chamada de LLM por trecho na extração, um resumo a cada ~20 trechos.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “Indexar”.</li><li>Lab: os presets de resolução e atualização; leia esperado × veio.</li><li>Passos “Responder” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['RAG por trechos (vetorial ou híbrido)','Perguntas pontuais cuja resposta cabe em 1–3 trechos; acervo que muda todo dia.','A resposta exige ligar fatos de documentos diferentes ou resumir o acervo inteiro.','Indexação barata e incremental (um embedding por trecho); não liga fatos espalhados.'],
   ['GraphRAG, busca local','Perguntas sobre uma entidade e suas relações a 1–2 saltos, sobre texto não estruturado.','As relações já existem num sistema (ERP, cadastro): carregue o dado direto. Pergunta sem entidade de partida.','Responde multi-salto em texto livre; paga extração por LLM no acervo todo e depende de resolução de entidades.'],
   ['GraphRAG, busca global (resumos de comunidades)','Perguntas sobre o acervo como um todo: temas, padrões, o que se repete.','Acervo que muda muito (resumos envelhecem); perguntas pontuais (resumo perde detalhe).','Visão do todo que trechos não dão; resumos custam na indexação e cada pergunta lê muitos deles.'],
   ['Banco de grafos + consulta (Cypher)','Esquema conhecido e estável, entidades resolvidas, resposta que precisa ser completa e auditável.','Perguntas abertas sobre temas; esquema que ninguém mantém; relações só existem em texto e ninguém valida a extração.','Exato, barato por consulta e explicável; exige esquema, carga e manutenção do banco.'],
   ['Não usar grafo','Acervo pequeno (cabe no contexto ou um RAG simples resolve) e perguntas pontuais.','Perguntas multi-salto frequentes e de alto valor.','Zero custo de extração; perguntas relacionais ficam fracas, e você sabe disso.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Duplicatas e fusões erradas','<p><b>Como acontece:</b> o LLM extrai o nome como está no texto (“Grupo Cume”, “Varejo Cume”, “FioNorte”). Sem resolução, o caminho se parte e a resposta sai <b>incompleta sem aviso</b>. Com resolução só por nome parecido, “Loja Brisa” e “Brisa Química” viram um nó e a resposta ganha <b>item falso</b>. <b>Detecção:</b> conjunto de perguntas com resposta conhecida (gabarito) e contagem de nós com nomes parecidos. <b>Recuperação:</b> normalização + tabela de aliases revisada + identificador externo quando existir; fila de revisão para casos duvidosos.</p>'],
   ['Relação inventada ou com nome livre','<p>Extração sem esquema gera “fornece”, “é fornecedora de”, “compra de” para a mesma coisa (e às vezes relações que o texto não afirma). Uma consulta Cypher com tipo fixo perde as variantes. <b>Mitigação:</b> esquema fixo de tipos no prompt, saída validada, trecho de origem em cada tripla para auditoria.</p>'],
   ['Índice desatualizado','<p>Documento novo: o índice vetorial só precisa do embedding dele. O grafo precisa extrair, resolver as entidades novas <b>contra as existentes</b> e, se houver busca global, reescrever os resumos das comunidades afetadas. Pular uma etapa deixa respostas velhas sem erro visível. Reconstruir tudo resolve, ao custo da indexação inteira de novo.</p>'],
   ['Custo de indexação e de consulta','<p>Uma chamada de LLM por trecho para extrair (ilustrativo: 400 docs ≈ 2.000 chamadas), mais resumos de comunidades. Na consulta, a busca global lê muitos resumos; a local com saltos demais traz o grafo inteiro para o contexto. Monitore chamadas por documento indexado, tokens por pergunta e a taxa de acerto no gabarito.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual abordagem resolve com o menor custo que ainda preserva a resposta? Pense antes de abrir.',itens:[
   ['FAQ interna com 30 documentos; perguntas do tipo “qual o prazo de X?”.','Não usar grafo (RAG simples ou contexto inteiro)','Acervo pequeno e perguntas pontuais: o grafo só adiciona custo de extração e manutenção.'],
   ['Due diligence sobre milhares de contratos em texto: “quais empresas ligadas aos clientes de X têm pendência?”.','GraphRAG, busca local (com resolução de entidades revisada)','Multi-salto sobre texto livre, sem sistema estruturado com essas relações.'],
   ['O ERP já tem as tabelas cliente–fornecedor e o status de auditoria.','Banco de grafos (ou SQL) com consulta','A relação já é dado estruturado: carregar e consultar é exato e barato; extrair do texto com LLM seria pior.'],
   ['Diretoria pede “os grandes temas de reclamação” em 50 mil atas, uma vez por trimestre.','GraphRAG, busca global (ou um resumo map-reduce direto, sem grafo)','Pergunta global sobre o todo; como é trimestral, compare com um map-reduce direto sobre os documentos antes de manter um grafo.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'O acervo fictício do palco',head:['Documento','O que afirma'],rows:[
  ['Contratos da Aurora Têxtil','Aurora fornece para Loja Brisa (prazo de entrega: 30 dias), Varejo Cume e Rede Duna.'],
  ['Ficha de fornecedores da Loja Brisa','Fio Norte Ltda. e Tinta Sol S.A. fornecem para a Brisa.'],
  ['Relatório de compras do Grupo Cume','Grupo Cume (o mesmo Varejo Cume) compra da Pack Sul e da FioNorte.'],
  ['Cadastro da Rede Duna','Embala Já fornece para a Duna.'],
  ['Relatório de auditorias','Vencidas: Tinta Sol, Pack Sul, Sol Tintas, Química Delta. Em dia: Fio Norte, Embala Já.'],
  ['Ficha da Brisa Química','Química Delta fornece para a Brisa Química (outra empresa, sem relação com a Aurora).'],
  ['Documento novo (opcional)','Auditoria da Embala Já Ltda. venceu; a Rede Duna relata falta de embalagem.']],nota:'Gabarito multi-salto: Tinta Sol e Pack Sul (+ Embala Já com o doc novo). Todas as empresas são fictícias.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['GraphRAG × banco de grafos','GraphRAG usa LLM para <b>construir</b> o grafo a partir de texto e para <b>responder</b> com ele. Um banco de grafos é armazenamento e consulta; pode ser carregado de dado estruturado, sem LLM.'],
  ['Grafo × LLM Wiki','A LLM Wiki (lab vizinho) cura páginas revisadas; o grafo guarda triplas extraídas em massa. Um é curadoria com controle de escrita; o outro é extração em escala com resolução.'],
  ['Busca local × top-k maior','Top-k maior traz mais trechos parecidos; a busca local segue relações, mesmo para trechos que não se parecem com a pergunta.'],
  ['“Achou nada” × “não existe”','Resposta vazia numa travessia pode ser duplicata, relação com nome errado ou grafo velho. Sem gabarito, parece verdade.']]}],

passosCfg:{perg:1,modo:1},
passos:[
 {titulo:'Indexar: do texto ao grafo',intro:'O que acontece com cada trecho antes da primeira pergunta, e onde a qualidade se decide.',passos:fl([
  ['Cortar em trechos','O mesmo chunking do RAG (lab vizinho). Cada trecho ganha um id: é ele que a tripla vai citar como origem.',null],
  ['Extrair com esquema','Um LLM lê cada trecho e devolve entidades e relações. O prompt fixa os tipos permitidos; sem isso, a mesma relação ganha vários nomes.',CODE_PROMPT],
  ['Validar a saída','JSON com o formato esperado, tipos dentro do esquema e o trecho de origem em cada relação. Relação sem origem é descartada.',CODE_TRIPLAS],
  ['Resolver entidades','Normalizar nomes, aplicar aliases revisados e mandar os casos duvidosos para revisão. Similaridade de nome sozinha funde empresas diferentes.',CODE_CHAVE],
  ['Gravar o grafo','Nós com atributos (auditoria), arestas tipadas, cada uma apontando para o trecho de origem.',null],
  ['Comunidades e resumos (se houver busca global)','Detectar grupos densos e pedir ao LLM um resumo de cada. É a parte que mais custa e a primeira a envelhecer.',null]],
  [{foco:['acervo'],cfg:{modo:1}},{foco:['extr'],caminho:['acervo','extr']},{foco:['extr']},{foco:['resol'],caminho:['extr','resol']},{foco:['grafo'],caminho:['resol','grafo']},{foco:['comun'],caminho:['grafo','comun'],cfg:{modo:2,perg:2}}])},
 {titulo:'Responder: local, global ou consulta',intro:'Três caminhos de pergunta, cada um bom para um tipo de pergunta.',passos:fl([
  ['Ligar a pergunta a entidades','“Aurora Têxtil” vira o nó da Aurora. Se a pergunta não cita entidade, a busca local não tem por onde começar.',null],
  ['Busca local: vizinhança + trechos','Anda N saltos, junta relações, atributos e os trechos de origem, e monta o contexto. 2 saltos para “fornecedores dos clientes”.',CODE_LOCAL],
  ['Cuidado com os saltos','Cada salto multiplica a vizinhança. 3 saltos já trazem os outros clientes dos fornecedores, e o contexto incha sem melhorar a resposta.',null],
  ['Busca global: map-reduce','Para “quais temas”, lê os resumos das comunidades em lotes e junta as respostas parciais.',CODE_GLOBAL],
  ['Consulta quando o esquema é fixo','Se os tipos são conhecidos e as entidades resolvidas, a travessia é uma consulta exata, sem LLM no meio. O LLM pode só redigir a resposta.',CODE_CYPHER],
  ['Medir com gabarito','Perguntas com resposta conhecida, conferindo itens faltando e itens a mais. Resposta vazia não é prova de que não existe.',null]],
  [{foco:['perg','busca'],caminho:['perg','busca']},{foco:['grafo','ctx'],caminho:['busca','grafo','ctx']},{foco:['ctx'],cfg:{saltos:3}},{foco:['comun'],caminho:['busca','comun','ctx'],cfg:{perg:2,modo:2}},{foco:['grafo'],caminho:['busca','grafo','ctx'],cfg:{modo:3}},{foco:['llm'],caminho:['ctx','llm']}])}],

cenarios:[
 Q('Pergunta pontual (“prazo de entrega do contrato Aurora–Brisa”), busca por trechos, sem grafo. O que acontece?',['Incompleta: precisa de grafo','Completa, e a indexação não gasta chamadas de LLM','Com erro: trecho errado','Completa, mas só com 3 saltos'],1,
  'A resposta está em um trecho. Grafo aqui só acrescentaria custo de extração.',
  {titulo:'Caminho feliz',situacao:'Pergunta pontual, RAG por trechos.',skill:'decidir',setup:{},rotulo:'pontual · trechos',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>`Completas ${P.c.ok||0} de ${P.c.resp||0}; indexação com LLM: ${fk(idxBase(P.cfg))} chamadas.`,
   erros:['Achar que todo RAG “fica melhor” com grafo.']}),
 Q('Pergunta multi-salto só com trechos (top-5). O que a resposta traz?',['Os dois fornecedores certos','Nada','Toda empresa com auditoria vencida no acervo, inclusive as sem relação com a Aurora','Só os clientes'],2,
  'Os trechos parecidos com a pergunta são os contratos da Aurora e o relatório de auditorias. Nenhum liga cliente a fornecedor; o modelo junta o que tem.',
  {titulo:'Multi-salto com trechos',situacao:'“Fornecedores dos clientes da Aurora com auditoria vencida”, top-5.',skill:'multisalto',setup:{perg:1,modo:0},rotulo:'multi-salto · trechos',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Veio: ${u.achou.join(', ')}. Esperado: ${u.verd.join(', ')}.`:'—'},
   erros:['Achar que aumentar o top-k resolve.','Confundir “trecho certo existe” com “trecho certo chega”.']}),
 Q('Busca local, 2 saltos, mas a resolução de entidades usa só similaridade de nome. O que muda?',['Nada','Fica incompleta','Aparece um fornecedor que não tem relação com a Aurora','Fica mais barata e igual'],2,
  '“Loja Brisa” e “Brisa Química” foram fundidas; o fornecedor da Brisa Química (Química Delta, auditoria vencida) entra na resposta. Fusão errada cria caminho falso.',
  {titulo:'Fusão errada',situacao:'Resolução por nome parecido.',skill:'resolucao',setup:{perg:1,modo:1,resol:2},rotulo:'nome parecido',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Veio: ${u.achou.join(', ')}.`:'—'},
   erros:['Achar que resolver entidades é só juntar o que parece igual.']}),
 Q('Busca local com 3 saltos em vez de 2. A resposta e o custo…',['Melhoram os dois','A resposta continua completa, mas o contexto quadruplica','A resposta piora e o custo cai','Nada muda'],1,
  'O terceiro salto traz os outros clientes dos fornecedores e o que mais estiver ligado. Neste palco a resposta segue correta; o contexto vai de 4k para 16k tokens (ilustrativo). Em grafos reais, o excesso também pode afogar o que importa.',
  {titulo:'Saltos demais',situacao:'Vizinhança de 3 saltos.',skill:'multisalto',antes:{perg:1,modo:1,saltos:2},setup:{perg:1,modo:1,saltos:3},rotulo:'3 saltos',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>`Contexto por pergunta: ${fk(tokens(P.cfg))} tokens; completas ${P.c.ok||0} de ${P.c.resp||0}.`,
   erros:['Achar que mais vizinhança é sempre mais contexto útil.']}),
 Q('Pergunta global (“temas de risco”) com busca local. O que acontece?',['Completa','Incompleta: sem entidade de partida, cobre só uma vizinhança','Erro de execução','Completa, mas cara'],1,
  'A busca local precisa de uma entidade na pergunta. Sem ela, olha uma vizinhança e generaliza a partir dela.',
  {titulo:'Global com local',situacao:'Pergunta sobre o acervo inteiro.',skill:'localglobal',setup:{perg:2,modo:1},rotulo:'global · local',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Temas: ${u.achou.join(', ')||'—'} de ${u.verd.length}.`:'—'},
   erros:['Achar que a busca local “vê o grafo todo”.']}),
 Q('Chegou um documento novo. O grafo foi atualizado (só ele). Pergunta global com resumos de comunidades. A resposta…',['Traz o tema novo','Não traz o tema novo: os resumos foram escritos antes','Dá erro','Fica com item errado'],1,
  'O grafo tem o fato, mas a busca global lê resumos. Sem reescrever os resumos das comunidades afetadas, o tema novo não existe para ela.',
  {titulo:'Resumos velhos',situacao:'Doc novo, atualização só do grafo.',skill:'atualizacao',setup:{perg:2,modo:2,novo:true,atual:1},rotulo:'resumos velhos',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Temas: ${u.achou.length} de ${u.verd.length}; faltou: ${u.verd.filter(x=>!u.achou.includes(x)).join(', ')||'nada'}.`:'—'},
   erros:['Achar que atualizar o grafo atualiza tudo o que deriva dele.']}),
 Q('Consulta Cypher com <code>[:FORNECE_PARA]</code>, mas a extração foi livre (sem esquema). O que a consulta devolve?',['Tudo certo','Só Tinta Sol: a relação da Pack Sul foi gravada com outro nome','Erro de sintaxe','Todos os fornecedores do acervo'],1,
  'A consulta é exata sobre o que está gravado. “COMPRA_DE” não casa com FORNECE_PARA. Consulta exata em grafo sujo dá resposta exata e incompleta.',
  {titulo:'Cypher sem esquema',situacao:'Extração livre, consulta com tipo fixo.',skill:'cypher',setup:{perg:1,modo:3,esquema:false},rotulo:'Cypher · extração livre',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Veio: ${u.achou.join(', ')||'nada'}.`:'—'},
   erros:['Achar que consulta exata garante resposta completa.']}),
 Q('Pergunta pontual respondida com busca global (resumos de comunidades). O resultado…',['Completo e mais barato','Incompleto: o resumo não guarda o prazo da cláusula','Com item errado','Igual ao de trechos'],1,
  'Resumo perde detalhe. Para “qual o prazo”, o trecho é a fonte certa.',
  {titulo:'Global para pergunta pontual',situacao:'Usar o martelo errado.',skill:'decidir',setup:{perg:0,modo:2},rotulo:'pontual · global',
   ate:P=>(P.c.resp||0)>=3,tempo:14,resultado:P=>`Completas ${P.c.ok||0} de ${P.c.resp||0}; contexto ${fk(tokens(P.cfg))} tokens.`,
   erros:['Achar que a busca global é uma busca “melhor” para tudo.']})],

skills:[
 {id:'multisalto',nome:'Reconhecer perguntas que trechos não respondem',curto:'Multi-salto',
  main:Q('Só com trechos (top-5), por que a pergunta “fornecedores dos clientes da Aurora com auditoria vencida” falha?',['O modelo é fraco','Nenhum trecho liga cliente a fornecedor, e os que ligam não se parecem com a pergunta','O top-k é pequeno; com 50 resolve'],1,'Similaridade não percorre caminho.',
   {setup:{perg:1,modo:0},rotulo:'multi-salto · trechos',ate:P=>(P.c.resp||0)>=2,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Veio: ${u.achou.join(', ')}.`:'—'}}),
  nar:Q('O trecho “o Grupo Cume compra da Pack Sul” cita a Aurora?',['Sim','Não: por isso não fica entre os mais parecidos com a pergunta','Depende do embedding'],1,'O fato existe, mas não se parece com a pergunta.'),
  devil:Q('“Então é só usar o grafo com o máximo de saltos.” Concorda?',['Sim, mais saltos, mais completo','Não: 2 saltos bastam aqui; 3 incham o contexto sem melhorar a resposta','Sim, o LLM filtra'],1,'Saltos são custo; use o caminho que a pergunta pede.'),
  explica:'Perguntas <b>multi-salto</b> pedem um caminho entre fatos em documentos diferentes. O RAG por trechos ordena por parecença com a pergunta, e o trecho intermediário não se parece. Um grafo guarda o caminho; a busca local anda o número de saltos que a pergunta exige (aqui, 2) e não mais.',
  reteste:Q('Qual destas é multi-salto?',['“Qual o CNPJ da Pack Sul?”','“Quais clientes da Aurora compram de alguém com auditoria vencida?”','“Resuma o contrato Aurora–Brisa”'],1,'Duas relações encadeadas + filtro.'),
  tarefa:{texto:'A pergunta multi-salto está sendo respondida só com trechos. Faça as <b>6 últimas</b> respostas saírem <b>completas e sem item errado</b>, com <b>no máximo 5k tokens</b> de contexto por pergunta.',setup:{perg:1,modo:0,saltos:3},restricao:c=>c.perg===1,
   check:P=>todosOk(P,6,r=>r.perg===1&&r.tok<=5000),dica:'Os trechos não guardam a ligação. Onde ela está guardada? E quanto da vizinhança a pergunta realmente precisa?',ok:'O caminho Aurora → clientes → fornecedores está no grafo, e você percorreu só o necessário.'}},
 {id:'resolucao',nome:'Resolver entidades sem fundir demais',curto:'Resolução',
  main:Q('Sem resolução de entidades, a busca local de 2 saltos devolve só a Tinta Sol. Por quê?',['A Pack Sul não está no acervo','“Varejo Cume” e “Grupo Cume” viraram nós diferentes; a Pack Sul está ligada ao que a Aurora não alcança','Faltou um salto'],1,'Duplicata parte o caminho.',
   {setup:{perg:1,modo:1,resol:0},rotulo:'sem resolução',ate:P=>(P.c.resp||0)>=2,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Veio: ${u.achou.join(', ')}.`:'—'}}),
  nar:Q('O LLM extraiu “Tinta Sol S.A.” de um documento e “Tinta Sol” de outro. Sem normalização, quantos nós existem?',['Um','Dois','Nenhum'],1,'O extrator grava o nome como está no texto.'),
  devil:Q('“Junto tudo que tem similaridade de nome alta, assim nunca perco caminho.” Bom?',['Sim','Não: “Loja Brisa” e “Brisa Química” viram um nó e a resposta ganha item falso','Só se o limiar for 0,9'],1,'Fusão errada é pior que duplicata: inventa caminho.'),
  explica:'A <b>resolução de entidades</b> decide quais nomes são a mesma coisa. Erra para os dois lados: <b>duplicata</b> parte o caminho (resposta incompleta sem aviso) e <b>fusão errada</b> cria caminho falso (item a mais). O que funciona: normalização (caixa, acento, sufixo), tabela de <b>aliases revisada</b>, identificador externo quando houver e revisão dos casos duvidosos. Meça com gabarito: itens faltando e itens a mais.',
  reteste:Q('Qual destes pares NÃO deve ser fundido automaticamente?',['“Fio Norte Ltda.” e “Fio Norte”','“Loja Brisa” e “Brisa Química”','“Tinta Sol S.A.” e “Tinta Sol”'],1,'Compartilhar uma palavra não faz duas empresas serem uma.'),
  tarefa:{texto:'A busca local devolve resposta incompleta. Mantendo a <b>busca local</b>, faça as <b>6 últimas</b> respostas multi-salto saírem <b>completas e sem nenhum item a mais</b>.',setup:{perg:1,modo:1,resol:0},restricao:c=>c.perg===1&&c.modo===1,
   check:P=>todosOk(P,6,r=>r.perg===1&&r.modo===1),dica:'Juntar mais não basta: confira na leitura se apareceu alguém que não deveria.',ok:'Os nomes da mesma empresa viraram um nó, e empresas diferentes continuaram separadas.'}},
 {id:'localglobal',nome:'Escolher entre busca local e global',curto:'Local × global',
  main:Q('“Quais temas de risco se repetem no acervo?” com busca local. Resultado?',['Completo','Incompleto: sem entidade de partida, cobre uma vizinhança','Com item errado'],1,'Busca local precisa de entidade na pergunta.',
   {setup:{perg:2,modo:1},rotulo:'global · local',ate:P=>(P.c.resp||0)>=2,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Temas: ${u.achou.length} de ${u.verd.length}.`:'—'}}),
  nar:Q('A pergunta “quais temas se repetem” cita alguma empresa?',['Sim','Não: é sobre o acervo inteiro','Cita a Aurora'],1,'Sem entidade, não há de onde partir.'),
  devil:Q('“Então uso a busca global para tudo.” E para “qual o prazo do contrato Aurora–Brisa”?',['Funciona igual','Incompleta: o resumo da comunidade não guarda a cláusula','Fica mais barata'],1,'Resumo perde detalhe; global é para perguntas sobre o todo.'),
  explica:'<b>Local</b>: parte de entidades citadas, junta vizinhança e trechos ligados; boa para “o que se liga a X”. <b>Global</b>: lê resumos de comunidades em map-reduce; boa para “o que se repete no acervo”. Global para pergunta pontual perde o detalhe; local para pergunta global vê só um pedaço. O custo da global cresce com o número de resumos lidos.',
  reteste:Q('“Quais os principais assuntos das reclamações de 2026?” Qual busca?',['Local','Global','Cypher'],1,'Pergunta sobre o todo, sem entidade de partida.'),
  tarefa:{texto:'A pergunta global está sendo respondida pela busca local. Faça as <b>6 últimas</b> respostas trazerem <b>todos os temas</b> do acervo.',setup:{perg:2,modo:1},restricao:c=>c.perg===2,
   check:P=>todosOk(P,6,r=>r.perg===2),dica:'Que parte do índice foi feita para responder sobre o acervo inteiro?',ok:'Resumos de comunidades cobrem o acervo; o map-reduce junta os temas de todos.'}},
 {id:'cypher',nome:'Saber quando uma consulta no grafo resolve melhor que o LLM',curto:'Cypher',
  main:Q('Consulta Cypher com <code>[:FORNECE_PARA]</code> sobre um grafo extraído sem esquema. O que volta?',['Tudo','Só o que foi gravado com esse tipo exato: falta a Pack Sul','Erro'],1,'Consulta exata sobre dado sujo.',
   {setup:{perg:1,modo:3,esquema:false},rotulo:'Cypher · livre',ate:P=>(P.c.resp||0)>=2,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Veio: ${u.achou.join(', ')||'nada'}.`:'—'}}),
  nar:Q('A extração livre gravou “Grupo Cume COMPRA_DE Pack Sul”. O padrão <code>(f)-[:FORNECE_PARA]->(c)</code> casa com isso?',['Sim','Não: tipo e direção diferentes','Só com OPTIONAL MATCH'],1,'O padrão casa tipo e direção.'),
  devil:Q('“Consulta é sempre melhor que LLM: exata e barata.” E para “quais temas de risco se repetem”?',['Melhor também','Não serve: tema não é campo do grafo','Igual'],1,'Consulta percorre estrutura; não resume texto.'),
  explica:'Com <b>esquema fixo</b> e <b>entidades resolvidas</b>, a travessia é uma consulta exata (Cypher, ou SQL se o dado já está em tabelas): completa dado o grafo, barata por pergunta e auditável. Ela depende da qualidade do grafo: tipo de relação com nome livre ou duplicata somem sem erro. E não responde perguntas de tema ou resumo.',
  reteste:Q('As relações cliente–fornecedor já estão no ERP. Melhor caminho para “fornecedores dos clientes de X”?',['Extrair do texto com LLM','Carregar do ERP e consultar','Busca global'],1,'Dado estruturado dispensa extração.'),
  tarefa:{texto:'A consulta Cypher devolve resposta incompleta. Mantendo a <b>consulta Cypher</b>, faça as <b>6 últimas</b> respostas multi-salto saírem completas e sem item a mais.',setup:{perg:1,modo:3,esquema:false},restricao:c=>c.perg===1&&c.modo===3,
   check:P=>todosOk(P,6,r=>r.perg===1&&r.modo===3),dica:'A consulta está certa. O que está gravado no grafo segue o vocabulário que ela usa?',ok:'Esquema fixo na extração: a relação tem um nome só e a consulta exata acha todos os caminhos.'}},
 {id:'atualizacao',nome:'Atualizar o índice quando chega documento novo',curto:'Atualização',
  main:Q('Doc novo; atualização só do grafo; pergunta global com resumos de comunidades. O tema novo aparece?',['Sim','Não: os resumos foram escritos antes do doc','Só na próxima semana'],1,'O que deriva do grafo também precisa ser refeito.',
   {setup:{perg:2,modo:2,novo:true,atual:1},rotulo:'resumos velhos',ate:P=>(P.c.resp||0)>=2,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Temas: ${u.achou.length} de ${u.verd.length}.`:'—'}}),
  nar:Q('No índice vetorial, o que precisa ser feito quando chega um documento?',['Reconstruir tudo','Gerar o embedding dos trechos dele','Nada'],1,'Por isso o RAG por trechos é fácil de manter atualizado.'),
  devil:Q('“Reconstruo o grafo inteiro a cada documento e pronto.” Problema?',['Nenhum','Custo: refaz a extração e os resumos do acervo todo a cada mudança','Perde dados'],1,'Correto, mas paga a indexação inteira de novo.'),
  explica:'Atualizar um grafo é mais difícil que um índice vetorial: extrair o doc novo, <b>resolver as entidades dele contra as existentes</b> (senão vira nó solto) e, se houver busca global, <b>reescrever os resumos das comunidades afetadas</b>. Reconstruir tudo é correto e caro. Na prática, combina-se atualização incremental com reconstruções periódicas.',
  reteste:Q('Atualização incremental, mas sem resolução de entidades. O doc novo cita “Embala Já Ltda.”. O que acontece?',['Entra no nó Embala Já','Vira um nó solto: a auditoria nova não chega à Rede Duna','Dá erro'],1,'Incremental depende de resolver contra o grafo existente.'),
  tarefa:{texto:'Chegou documento novo e a pergunta global perdeu um tema. Faça as <b>6 últimas</b> respostas trazerem todos os temas <b>sem reconstruir tudo</b> (atualização com no máximo 50 chamadas de LLM).',setup:{perg:2,modo:2,novo:true,atual:0},restricao:c=>c.perg===2&&c.novo,
   check:P=>todosOk(P,6,r=>r.perg===2&&r.upd<=50),dica:'O grafo não basta: o que a busca global lê de verdade?',ok:'Atualização incremental até os resumos afetados: tema novo presente, sem pagar a indexação inteira.'}},
 {id:'decidir',nome:'Decidir quando NÃO vale construir grafo',curto:'Decidir',
  main:Q('Acervo de 40 documentos, perguntas pontuais. Vale montar GraphRAG com busca global?',['Sim, fica mais completo','Não: as respostas pioram (resumo perde detalhe) e a indexação custa sem retorno','Só com Cypher'],1,'Pergunta pontual pede trecho.',
   {setup:{perg:0,modo:2,acervo:0},rotulo:'40 docs · global',ate:P=>(P.c.resp||0)>=2,tempo:12,resultado:P=>`Completas ${P.c.ok||0} de ${P.c.resp||0}; indexação ${fk(idxBase(P.cfg))} chamadas.`}),
  nar:Q('Para “qual o prazo do contrato Aurora–Brisa”, onde está a resposta?',['Num trecho do contrato','Num resumo de comunidade','Numa relação do grafo'],0,'Trecho é a fonte de detalhe.'),
  devil:Q('“A busca local também acerta a pontual. Então uso grafo, por garantia.” Bom?',['Sim','Não: acerta, mas paga extração por LLM no acervo todo para o que trechos já resolviam','Só se o acervo crescer'],1,'Acertar não basta; o custo precisa de motivo.'),
  explica:'Grafo vale quando há perguntas <b>multi-salto ou globais</b> frequentes e de valor, e o acervo é grande demais para caber no contexto. Com acervo pequeno e perguntas pontuais, RAG por trechos (ou o contexto inteiro) resolve sem custo de extração e sem manter resolução de entidades e resumos.',
  reteste:Q('Qual sinal indica que o grafo começou a valer?',['O acervo passou de 100 documentos','Perguntas de “quem se liga a quem” ou “o que se repete” aparecem com frequência e o gabarito mostra trechos falhando nelas','O modelo ficou mais caro'],1,'A decisão vem do tipo de pergunta medido, não do tamanho em si.'),
  tarefa:{texto:'Acervo pequeno, perguntas pontuais, e o time montou busca global. Faça as <b>6 últimas</b> respostas saírem completas <b>sem nenhuma chamada de LLM na indexação</b>.',setup:{perg:0,modo:2,acervo:0},restricao:c=>c.perg===0,
   check:P=>todosOk(P,6,r=>r.perg===0&&r.base+r.upd===0),dica:'Qual estratégia responde pontual sem precisar de grafo?',ok:'Trechos resolvem pergunta pontual; o grafo não era necessário.'}}],

diagnostico:[
 Q('Por que o RAG por trechos costuma falhar em “fornecedores dos clientes de X”?',['Porque o modelo não sabe SQL','Porque os fatos estão em trechos diferentes que não se parecem com a pergunta','Porque o top-k é sempre 5','Não sei'],1,'',{skill:'multisalto'}),
 Q('“Grupo Cume” e “Varejo Cume” são a mesma empresa. Sem resolução de entidades, o que acontece no grafo?',['Nada','Dois nós; caminhos se partem','O grafo junta sozinho','Não sei'],1,'',{skill:'resolucao'}),
 Q('Para “quais temas se repetem no acervo?”, qual busca?',['Local','Global (resumos de comunidades)','Cypher','Não sei'],1,'',{skill:'localglobal'}),
 Q('Quando uma consulta Cypher é melhor que pedir ao LLM?',['Sempre','Com esquema fixo e entidades resolvidas, para travessias exatas','Para perguntas de tema','Não sei'],1,'',{skill:'cypher'}),
 Q('Chegou um documento novo. O que é mais difícil de manter em dia?',['O índice vetorial','O grafo e os resumos de comunidades','Nenhum','Não sei'],1,'',{skill:'atualizacao'})],

final:{pergunta:Q('Palco: pergunta multi-salto só com trechos, resolução por nome parecido, extração livre, doc novo e grafo sem atualização. Qual o conjunto de correções?',['Só trocar para busca local','Grafo (busca local de 2 saltos, ou Cypher com esquema fixo), resolução com aliases revisados e atualização incremental do grafo','Reconstruir tudo a cada documento','Aumentar o top-k'],1,'Trechos não ligam as pontas; fusão por nome cria item falso; extração livre quebra a consulta; grafo sem o doc novo perde o fornecedor novo. Reconstruir tudo funciona, mas paga a indexação inteira.',
  {setup:{perg:1,modo:0,resol:2,esquema:false,novo:true,atual:0},rotulo:'multi-salto quebrado',tempo:6}),
 tarefa:{texto:'Com o documento novo no acervo, faça as <b>8 últimas</b> respostas multi-salto saírem <b>completas e sem item a mais</b>, com <b>até 5k tokens</b> de contexto por pergunta e atualização do grafo de <b>no máximo 50 chamadas</b> de LLM (nada de reconstruir tudo).',
  setup:{perg:1,modo:0,resol:2,esquema:false,novo:true,atual:0},restricao:c=>c.perg===1&&c.novo,
  check:P=>todosOk(P,8,r=>r.perg===1&&r.tok<=5000&&r.upd<=50),
  dica:'Três camadas: onde a ligação fica guardada, se os nomes certos viraram um nó só (e só eles), e se o grafo sabe do documento novo.',
  ok:'Caminho no grafo, entidades resolvidas sem fusão errada e atualização incremental: a resposta tem os três fornecedores e nenhum a mais, a um custo controlado.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · O grafo que respondia “nenhum”','<p><b>Contexto.</b> Um time montou GraphRAG sobre contratos e perguntou quais fornecedores de um cliente tinham pendência. <b>Problema.</b> Resposta “nenhum”, com confiança. <b>Investigação.</b> O cliente aparecia com três grafias; a pendência estava ligada a uma delas. <b>Correção.</b> Normalização + tabela de aliases revisada + gabarito de 30 perguntas multi-salto conferindo itens faltando. <b>Aprendizado.</b> Resposta vazia de travessia não prova ausência.</p>'],
  ['Case 2 · A fusão que inventou um fornecedor','<p><b>Contexto.</b> Para reduzir duplicatas, alguém fundiu nós com nomes de similaridade alta. <b>Sintoma.</b> Apareceram fornecedores sem contrato com o cliente. <b>Correção.</b> Fusão automática só com regra forte (identificador externo ou alias revisado); o resto vai para fila de revisão. <b>Aprendizado.</b> Duplicata perde caminho; fusão errada inventa caminho. Meça os dois.</p>'],
  ['Case 3 · Os resumos de março','<p><b>Contexto.</b> Busca global sobre atas, com atualização incremental que só extraía triplas dos documentos novos. <b>Problema.</b> Em junho, os temas ainda eram os de março. <b>Correção.</b> Marcar comunidades tocadas por documentos novos e reescrever só esses resumos; reconstrução completa mensal. <b>Aprendizado.</b> Tudo o que deriva do grafo tem prazo de validade.</p>'],
  ['Case 4 · O grafo que já existia','<p><b>Contexto.</b> Um time planejava extrair relações cliente–fornecedor de PDFs com LLM. <b>Descoberta.</b> As mesmas relações estavam em tabelas do ERP. <b>Decisão.</b> Carregar o ERP num banco de grafos e consultar com Cypher; LLM só para o texto livre dos relatórios. <b>Aprendizado.</b> Extração por LLM é para o que não existe estruturado.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Grafo para perguntas pontuais','Custo de indexação sem ganho de acerto','Trechos; grafo só para multi-salto/global'],
   ['Sem resolução de entidades','Resposta incompleta sem aviso','Normalização + aliases revisados + gabarito'],
   ['Resolução só por nome parecido','Item a mais na resposta','Regra forte para fusão automática; revisão humana'],
   ['Extração sem esquema','Consulta exata perde relações','Tipos fixos no prompt e validação da saída'],
   ['Saltos demais','Contexto enorme, resposta não melhora','Saltos que a pergunta exige'],
   ['Atualizar só as triplas','Busca global com temas velhos','Reescrever resumos das comunidades afetadas'],
   ['Incremental sem resolver contra o grafo','Nó novo solto, caminho não fecha','Resolver entidades do doc novo contra as existentes']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Extração com esquema fixo','Relações consultáveis e consistentes','Perde o que não cabe no esquema'],['Extração livre','Captura relações inesperadas','Vocabulário inconsistente; difícil consultar'],['Resolução com revisão humana','Menos fusões erradas','Fila de revisão e tempo'],['Atualização incremental','Barata','Comunidades e resumos derivam; precisa de reconstrução periódica'],['Reconstruir tudo','Índice consistente','Custo da indexação inteira a cada vez']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Dê um exemplo de pergunta que um RAG por trechos não responde bem e explique por quê.',partes:[['Resposta.','“Quais fornecedores dos clientes de X têm auditoria vencida?”: os fatos estão em documentos diferentes; o trecho que liga cliente a fornecedor não cita X e não se parece com a pergunta. Ou uma pergunta global: “quais temas se repetem?”, em que top-k é só uma amostra.'],['Armadilha.','Responder “é só aumentar o top-k”.','mid']]},
   {q:'Como você mediria a qualidade da resolução de entidades?',partes:[['Resposta.','Gabarito de perguntas multi-salto com respostas conhecidas, medindo itens faltando (duplicatas) e itens a mais (fusões erradas); amostragem de pares fundidos para revisão.']]},
   {q:'Quando você NÃO usaria GraphRAG?',partes:[['Resposta.','Acervo pequeno, perguntas pontuais, ou relações que já existem em sistema estruturado (consulta direta é melhor). E quando o acervo muda tanto que não dá para manter grafo e resumos em dia pelo valor que trazem.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: mostre as triplas que um trecho de contrato geraria, com esquema fixo e sem esquema.','Falhas: me dê cinco pares de nomes de empresa e diga quais devem ser fundidos, com o porquê.','Arquiteto: desenhe a atualização incremental de um GraphRAG com resolução contra o grafo e resumos de comunidades.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Tripla · entidade · relação · multi-salto × pergunta global'],['Dependentes','Extração com esquema · resolução de entidades · busca local · comunidades e resumos · busca global'],['Avançados','Atualização incremental · consulta em banco de grafos · gabarito de itens faltando/a mais · decisão de não usar grafo'],['Labs relacionados','RAG ponta a ponta (antes) · Embeddings (antes) · LLM Wiki (curadoria × extração) · Evals (gabarito)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Tripla','(sujeito, relação, objeto).'],['Multi-salto','Pergunta que exige encadear relações.'],['Resolução de entidades','Decidir quais nomes são a mesma coisa.'],['Comunidade','Grupo de nós densamente ligados.'],['Map-reduce','Respostas parciais por lote, juntadas no fim.'],['Cypher','Linguagem de consulta a grafos por padrões de nós e arestas.']]},
 {tipo:'lista',titulo:'Referências',itens:['Edge et al., “From Local to Global: A Graph RAG Approach to Query-Focused Summarization”, Microsoft Research, 2024 (<a href="https://arxiv.org/abs/2404.16130">arXiv:2404.16130</a>)','Traag, Waltman e van Eck, “From Louvain to Leiden: guaranteeing well-connected communities”, Scientific Reports, 2019 (detecção de comunidades)','<a href="https://neo4j.com/docs/cypher-manual/current/">Neo4j — Cypher Manual</a> (MATCH, WHERE, RETURN, collect)','Lewis et al., “Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks”, 2020 (<a href="https://arxiv.org/abs/2005.11401">arXiv:2005.11401</a>)']}]
};

/* ---------- Lab livre: esperado × veio ---------- */
window.TEMA.labExtra=function(box,{palco,el,H}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const u=palco.s.ult;const key=u?u.n+'|'+JSON.stringify(palco.cfg):'0';if(key===prev)return;prev=key;
  if(!u){out.replaceChildren(H('p','muted','Aguardando a primeira pergunta.'));return}
  const falta=u.verd.filter(x=>!u.achou.includes(x)),mais=u.achou.filter(x=>!u.verd.includes(x));
  out.replaceChildren(H('p',null,`<b>“${PERG[u.perg].txt}”</b>`),
   H('p',null,`Esperado: ${u.verd.join(', ')}.`),
   H('p',null,`Veio: ${u.achou.length?u.achou.join(', '):'nada útil'}.`+(falta.length?` <b>Faltou:</b> ${falta.join(', ')}.`:'')+(mais.length?` <b>A mais:</b> ${mais.join(', ')}.`:'')),
   H('p','muted',`Por quê: ${u.causa}.`))};
 box.append(H('h3',null,'Esperado × veio'),H('p','muted','Gabarito do acervo fictício; a simulação é determinística.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
