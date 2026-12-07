/* Tema: Prompt caching (cache de prefixo). Simulação didática: tokens e custos ilustrativos; não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const pct=(a,b)=>b?Math.round(a/b*100):0;
const fk=n=>n>=1000?(n/1000).toFixed(1).replace('.',',').replace(',0','')+'k':String(Math.round(n));
/* tamanhos ilustrativos (tokens) */
const TOK={T:500,S:700,Q:150,W:5};
const MINS=[512,1024,2048,4096];
const BPN=['nenhum','fim do system','fim dos docs','último bloco'];
const BPC=['nenhum','fim system','fim docs','último bloco'];
const NOME={T:'Tools',S:'System',D:'Docs',Q:'Pergunta'};
const ttlMin=c=>c.ttl1h?60:5;

/* monta os blocos na ordem em que a API renderiza: tools -> system -> messages */
function blocos(c,id,t,ping){
 const T={id:'T',k:c.toolsVar?'T~'+id:'T',tok:TOK.T};
 const S={id:'S',k:'S'+c.versao+(c.relogio?'@'+t:''),tok:TOK.S};
 const D={id:'D',k:'D'+c.docs,tok:c.docs*1000};
 const P={id:'Q',k:ping?'W':'Q'+id,tok:ping?TOK.W:TOK.Q};
 return c.ordem?[T,S,D,P]:[T,S,P,D]}
function bpIdx(c,bl){if(c.bp===0)return -1;if(c.bp===1)return bl.findIndex(b=>b.id==='S');if(c.bp===2)return bl.findIndex(b=>b.id==='D');return bl.length-1}
const pkey=(bl,j)=>bl.slice(0,j+1).map(b=>b.k).join('|');
const ptok=(bl,j)=>{let s=0;for(let x=0;x<=j;x++)s+=bl[x].tok;return s};

/* um pedido à API: procura a maior entrada válida até o breakpoint (lookback), lê, grava o que faltar */
function processa(P,bl,t){const c=P.cfg,s=P.s,b=bpIdx(c,bl),ttl=ttlMin(c),total=ptok(bl,bl.length-1);
 let read=0,write=0,hit=-1,expirou=false,abaixo=false;
 if(b>=0&&ptok(bl,b)<MINS[c.min])abaixo=true;
 else if(b>=0){
  for(let j=b;j>=0;j--){const e=s.cache[pkey(bl,j)];if(e&&e.exp>t){hit=j;break}}
  if(hit>=0){read=ptok(bl,hit);s.cache[pkey(bl,hit)].exp=t+ttl}
  if(hit<b){const k=pkey(bl,b);expirou=!!s.cache[k];write=ptok(bl,b)-read;s.cache[k]={exp:t+ttl}}}
 const inp=total-read-write;
 return {read,write,inp,total,b,expirou,abaixo,custo:inp+write*(c.ttl1h?2:1.25)+read*.1}}

function classifica(c,bl,r){const stable=r.total-bl.find(x=>x.id==='Q').tok;
 if(c.bp===0)return ['fail','sem cache_control'];
 if(r.abaixo)return ['fail','abaixo do mínimo'];
 if(r.read>=stable)return ['ok','acerto'];
 if(r.read>0)return ['fail','parcial'];
 if(c.relogio||c.toolsVar)return ['fail','invalidado'];
 if(bl.slice(0,r.b+1).some(x=>x.id==='Q'))return ['fail','pergunta no prefixo'];
 if(r.expirou)return ['fail','expirou'];
 return ['mid','frio']}

const CAUSA={
 'sem cache_control':'Nenhum breakpoint: a API não grava nem lê cache. Todo o prompt passa pelo prefill.',
 'abaixo do mínimo':'O prefixo até o breakpoint é menor que o mínimo cacheável do modelo: nada é gravado, sem erro nenhum (cache_creation = 0).',
 'acerto':'O prefixo estável veio do cache; só a pergunta passou pelo prefill.',
 'parcial':'Só uma parte do prefixo veio do cache; o resto do conteúdo estável foi reprocessado.',
 'invalidado':'Um byte mudou no começo do prompt (data/hora no system ou ordem das tools): o prefixo é novo a cada chamada.',
 'pergunta no prefixo':'O breakpoint ficou depois da parte variável: cada chamada grava uma entrada que nenhuma outra vai ler.',
 'expirou':'A entrada existia, mas o TTL venceu antes da próxima chamada. Gravou de novo.',
 'frio':'Primeira vez deste prefixo (ou nova versão do prompt): gravação esperada; as próximas devem ler.'};

function ping(P,t){const c=P.cfg,s=P.s;const bl=blocos(c,'p'+t,t,true);const r=processa(P,bl,t);s.pend+=r.custo;s.pingN++;P.count('aq')}

function pedido(P){const c=P.cfg,s=P.s,ttl=ttlMin(c);let t;
 if(s.n===0){t=0;if(c.aquecer)ping(P,-1)}
 else{t=s.t+c.gap;if(c.aquecer)for(let tp=s.t+(ttl-1);tp<t;tp+=ttl-1)ping(P,tp)}
 s.t=t;s.n++;const id='r'+s.n;
 const bl=blocos(c,id,t,false);const r=processa(P,bl,t);const [tone,causa]=classifica(c,bl,r);
 const rec=Object.assign({n:s.n,t,tone,causa,base:r.total,pings:s.pingN},r);rec.custo+=s.pend;s.pend=0;s.pingN=0;
 s.antBl=s.ultBl;s.ultBl=bl.map(x=>({id:x.id,k:x.k,tok:x.tok}));
 for(const k in s.cache)if(s.cache[k].exp<t-120)delete s.cache[k];
 const fim=()=>{s.ult=rec;s.hist.push(rec);if(s.hist.length>30)s.hist.shift();
  P.count('req');if(tone!=='ok')P.count('reproc');P.win('req',tone);
  P.log('req',{n:rec.n,t,read:r.read,write:r.write,inp:r.inp,causa})};
 if(rec.pings)P.send('app','api','mid',null,{ring:true,r:4});
 P.send('tools','app',c.toolsVar?'fail':'ok');P.send('system','app',c.relogio?'fail':'ok');
 if(c.docs)P.send('docs','app','ok');
 P.send('pergunta','app','ok',()=>P.send('app','api','ok',()=>P.send('api','cache','ok',()=>
  P.send('cache','api',r.read?'ok':'blocked',()=>{if(r.write)P.send('api','cache','mid');
   P.send('api','prefill',tone,()=>P.send('prefill','resposta','ok',()=>P.send('resposta','usage','ok',fim)))}))))}

const ult=(P,n)=>(P.s.hist||[]).slice(-n);
const taxa=h=>{let a=0,b=0;h.forEach(r=>{a+=r.read;b+=r.total});return b?a/b:0};
const custoRel=h=>{let a=0,b=0;h.forEach(r=>{a+=r.custo;b+=r.base});return b?a/b:0};
const todosOk=(P,n)=>{const h=ult(P,n);return h.length>=n&&h.every(r=>r.tone==='ok')};

const palco={
 nodes:[
  {id:'tools',label:'Tools',x:.1,y:.16},{id:'system',label:'System',x:.36,y:.16},{id:'docs',label:'Docs',x:.62,y:.16},{id:'pergunta',label:'Pergunta',x:.88,y:.16},
  {id:'app',label:'App',x:.36,y:.5},{id:'api',label:'API',x:.62,y:.5},{id:'cache',label:'Cache',x:.88,y:.5},
  {id:'prefill',label:'Prefill',x:.36,y:.84},{id:'resposta',label:'Resposta',x:.62,y:.84},{id:'usage',label:'usage',x:.88,y:.84}],
 edges:[{from:'tools',to:'app'},{from:'system',to:'app'},{from:'docs',to:'app'},{from:'pergunta',to:'app',bend:-.06},
  {from:'app',to:'api'},{from:'api',to:'cache',dash:true},{from:'api',to:'prefill'},{from:'prefill',to:'resposta'},{from:'resposta',to:'usage'}],
 defaults:{gap:2,ttl1h:false,aquecer:false,ordem:true,bp:2,relogio:false,toolsVar:false,versao:1,docs:6,min:1},
 controls:[
  {type:'range',key:'gap',label:'Minutos entre requisições',min:1,max:90,fmt:v=>v+' min'},
  {type:'toggle',key:'ttl1h',label:'TTL do cache',onTxt:'1 hora',offTxt:'5 min'},
  {type:'toggle',key:'aquecer',label:'Aquecimento (max_tokens: 0)'},
  {type:'range',key:'bp',label:'cache_control em',min:0,max:3,fmt:v=>BPN[v]},
  {type:'toggle',key:'ordem',label:'Ordem do prompt',onTxt:'estável primeiro',offTxt:'pergunta antes dos docs'},
  {type:'toggle',key:'relogio',label:'Data/hora no system'},
  {type:'toggle',key:'toolsVar',label:'Tools em ordem variável'},
  {type:'range',key:'versao',label:'Versão do system',min:1,max:3,fmt:v=>['','v1','v2 · +1 espaço','v3 · revisado'][v]},
  {type:'range',key:'docs',label:'Documentos estáveis',min:0,max:12,fmt:v=>v+'k tokens'},
  {type:'range',key:'min',label:'Mínimo cacheável do modelo',min:0,max:3,fmt:v=>MINS[v]+' tokens'}],
 presets:[
  {label:'Sem cache_control',cfg:{bp:0}},
  {label:'Data/hora no system',cfg:{relogio:true}},
  {label:'Pergunta antes dos docs',cfg:{ordem:false}},
  {label:'Tools em ordem variável',cfg:{toolsVar:true}},
  {label:'Tráfego a cada 20 min',cfg:{gap:20}},
  {label:'Prompt curto, mínimo alto',cfg:{docs:1,min:3}}],
 counters:[
  {key:'req',label:'Requisições'},
  {key:'taxaC',label:'Lido do cache',get:P=>P.s.hist&&P.s.hist.length?pct(taxa(ult(P,10)),1)+'%':'—',dep:['req']},
  {key:'custoC',label:'Custo × sem cache',get:P=>P.s.hist&&P.s.hist.length?pct(custoRel(ult(P,10)),1)+'%':'—',dep:['req']},
  {key:'reproc',label:'Prefixo reprocessado',tone:'fail'},
  {key:'aq',label:'Aquecimentos',tone:'mid'},
  {key:'pfC',label:'Prefill (última)',get:P=>P.s.ult?fk(P.s.ult.inp+P.s.ult.write)+' tok':'—',dep:['req']}],
 windows:[{key:'req',label:'Últimas requisições',size:10}],
 legend:[['ok','prefixo lido do cache'],['mid','gravação esperada (frio) ou aquecimento'],['fail','prefixo reprocessado sem necessidade'],['mute','bloqueado / sem leitura']],
 configNome:'requisição montada (simulação, tokens ilustrativos)',
 init(){return {n:0,t:0,cache:{},hist:[],pend:0,pingN:0,ult:null,ultBl:null,antBl:null}},
 tick(P){P.every('req',2.4,()=>pedido(P))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult;
  P.node('tools',{st:c.toolsVar?'alert':'on',sub:c.toolsVar?'ordem varia':'fixas · 500'});
  P.node('system',{st:c.relogio?'alert':'on',sub:c.relogio?'tem data/hora':'v'+c.versao+' · 700'});
  P.node('docs',{st:c.docs?'on':'off',sub:c.docs?c.docs+'k tokens':'vazio'});
  P.node('pergunta',{st:c.ordem?'on':'alert',sub:c.ordem?'no fim':'antes dos docs'});
  P.node('app',{st:'on',sub:'t = '+s.t+' min'});
  P.node('api',{st:c.bp===0?'off':'on',sub:'bp: '+BPC[c.bp]});
  P.node('cache',{st:!u?'idle':u.read?'on':u.tone==='mid'?'mid':'alert',sub:'TTL '+(c.ttl1h?'1 h':'5 min')+(c.aquecer?' +aq':'')});
  P.node('prefill',{st:!u?'idle':u.tone==='ok'?'on':u.tone==='mid'?'mid':'alert',sub:u?fk(u.inp+u.write)+' tokens':'—'});
  P.node('resposta',{st:u?'on':'idle',sub:u?'#'+u.n:'—'});
  P.node('usage',{st:!u?'idle':u.read?'on':'alert',sub:u?'lido '+fk(u.read):'—'})},
 configText(c){const bl=blocos(c,'{id}','{agora}',false),b=bpIdx(c,bl);const L=['# ordem de renderização: tools -> system -> messages','# tokens ilustrativos; minimo cacheavel: '+MINS[c.min]+' (depende do modelo)'];
  bl.forEach((x,i)=>{let nome=x.id==='T'?'tools: ['+(c.toolsVar?'ordem de um set, muda a cada chamada':'abrir_chamado, buscar_pedido, calcular_frete')+']'
   :x.id==='S'?'system: instrucoes-v'+c.versao+(c.versao===2?' (+1 espaço no fim)':c.versao===3?' (texto revisado)':'')+(c.relogio?' + "Agora: {data e hora}"':'')
   :x.id==='D'?'docs: manual da loja ('+c.docs+'k tokens)':'pergunta do usuário (varia sempre)';
   L.push((i+1)+'. '+nome);if(i===b)L.push('   cache_control: {type: ephemeral'+(c.ttl1h?', ttl: 1h':'')+'}')});
  if(c.bp===0)L.push('# sem cache_control: nada é gravado nem lido');
  L.push('intervalo_entre_requisicoes: '+c.gap+' min');
  L.push('aquecimento: '+(c.aquecer?'max_tokens: 0 a cada '+(ttlMin(c)-1)+' min ocioso':'desligado'));
  return L.join('\n')},
 leitura(P){const s=P.s,u=s.ult,t=[];if(!u)return 'Aguardando a primeira requisição…';
  t.push(`Requisição #${u.n} (t = ${u.t} min): <code>cache_read_input_tokens</code> ${u.read}, <code>cache_creation_input_tokens</code> ${u.write}, <code>input_tokens</code> ${u.inp}. <b>${u.causa}</b>: ${CAUSA[u.causa]}`);
  if(u.pings)t.push(`Antes dela, ${u.pings} aquecimento(s) mantiveram (ou tentaram manter) a entrada viva.`);
  const h=ult(P,10);t.push(`Últimas ${h.length}: ${pct(taxa(h),1)}% dos tokens de entrada vieram do cache; custo de entrada ${pct(custoRel(h),1)}% do custo sem cache (multiplicadores ilustrativos).`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_REQ=`import os
import anthropic

client = anthropic.Anthropic()
MODELO = os.environ["MODELO"]  # id do modelo que você usa

INSTRUCOES = open("prompts/instrucoes-v1.txt").read()  # congelado
MANUAL = open("docs/manual.txt").read()                # estável

def perguntar(pergunta: str):
    return client.messages.create(
        model=MODELO,
        max_tokens=2000,
        system=[
            {"type": "text", "text": INSTRUCOES},
            {"type": "text", "text": MANUAL,
             "cache_control": {"type": "ephemeral"}},
        ],
        messages=[{"role": "user", "content": pergunta}],
    )`;
const CODE_USAGE=`r = perguntar("Qual o prazo para trocar um produto?")
u = r.usage
lido = u.cache_read_input_tokens or 0
gravado = u.cache_creation_input_tokens or 0
total = u.input_tokens + gravado + lido
print(f"lido={lido} gravado={gravado} sem_cache={u.input_tokens}")
print(f"fração lida do cache: {lido / total:.0%}")`;
const CODE_WARM=`# aquecimento: roda o prefill e grava o cache, sem gerar saída
client.messages.create(
    model=MODELO,
    max_tokens=0,
    system=[
        {"type": "text", "text": INSTRUCOES},
        {"type": "text", "text": MANUAL,
         "cache_control": {"type": "ephemeral"}},
    ],
    messages=[{"role": "user", "content": "aquecimento"}],
)`;
const CODE_TOOLS=`import json

# ordem determinística: mesma lista, mesmos bytes, toda chamada
tools = sorted(TOOLS, key=lambda t: t["name"])

# JSON estável dentro do prompt
contexto = json.dumps(dados, sort_keys=True, ensure_ascii=False)`;

const CON=[
 ['Prefill','A fase em que o modelo lê o prompt inteiro antes de gerar o primeiro token de saída.','Num transformer, cada token do prompt passa por todas as camadas e deixa, em cada camada, vetores de chave e valor (KV) usados pela atenção. Com 7 mil tokens de prefixo, esse trabalho se repete a cada chamada se nada for reaproveitado: custo de entrada e tempo até o primeiro token.','Ler o manual inteiro de novo antes de responder cada cliente.','Assistente com 7k tokens de manual e pergunta de 150: sem cache, 98% do trabalho de leitura é repetido.'],
 ['Cache de prefixo','O provedor guarda o resultado do processamento de um começo de prompt e reaproveita quando outro pedido começa exatamente igual.','A atenção é causal: o que o modelo calcula para o token N depende de todos os tokens antes dele. Por isso só um <b>prefixo</b> idêntico pode ser reaproveitado; mudar um byte na posição N invalida tudo dali para frente. A Anthropic não documenta a implementação interna; o modelo mental de “KV do prefixo” serve para prever o comportamento.','Massa-mãe: só o recheio muda.','Mesmo system + mesmos docs + pergunta nova = leitura do cache.'],
 ['Breakpoint (cache_control)','Marca o ponto até onde o prefixo deve ser gravado e procurado.','Na API da Anthropic, <code>"cache_control": {"type": "ephemeral"}</code> em um bloco (tool, bloco de system, bloco de mensagem). Até 4 por requisição. Também existe o <code>cache_control</code> no nível da requisição, que coloca o breakpoint no último bloco cacheável automaticamente.','Marcador de página no manual.','Breakpoint no fim dos documentos, não no fim da pergunta.'],
 ['TTL','Quanto tempo uma entrada sobrevive sem ser usada.','Padrão de 5 minutos; existe a opção <code>"ttl": "1h"</code>. Cada leitura renova o prazo sem custo extra. O prazo conta a partir do início da requisição que gravou ou leu.','Validade que renova a cada uso.','Pedidos a cada 2 min mantêm o cache de 5 min vivo indefinidamente.'],
 ['Campos de uso','A resposta diz quanto foi lido, gravado e processado sem cache.','<code>cache_read_input_tokens</code> (lido do cache), <code>cache_creation_input_tokens</code> (gravado nesta chamada) e <code>input_tokens</code> (só o resto sem cache). O tamanho do prompt é a soma dos três.','Extrato do cartão: não adivinhe, leia.','Leitura zero em chamadas repetidas = invalidador silencioso.'],
 ['Mínimo cacheável','Prefixos curtos demais não são cacheados.','Depende do modelo (na documentação consultada, de 512 a 4.096 tokens). Abaixo dele não há erro: só <code>cache_creation_input_tokens: 0</code>.','Não vale abrir conta para guardar um centavo.','Prompt de 800 tokens não cacheia em modelo com mínimo 1.024.']];

window.TEMA={
id:'ia-prompt-caching',titulo:'Prompt caching',curto:'Prompt caching',alvo:4,
premissa:'Nível assumido: dev que já chama uma API de LLM e conhece o lab “Prompt e contexto” (estrutura do prompt) e o lab “LLMOps” (custo e latência). Aqui o recorte é só o cache de prefixo do provedor. Fatos da API conferidos na documentação da Anthropic em dez/2026; tokens, custos e o mínimo cacheável do palco são ilustrativos. A simulação não chama modelo.',
palco,
inicio:{titulo:'O mesmo começo de prompt não precisa ser lido duas vezes',
 lead:'Todo pedido a um LLM começa com o prefill: o modelo lê o prompt inteiro antes de escrever. Se 7 mil tokens de instruções e documentos se repetem em toda chamada, você paga e espera por essa leitura toda vez. O prompt caching guarda o processamento de um prefixo e reaproveita quando o próximo pedido começa igual, byte a byte. A engenharia está em montar o prompt para que isso aconteça e em medir se aconteceu.',
 pontos:[['Por que existe','Reprocessar o mesmo prefixo custa tokens de entrada e tempo até o primeiro token. Em assistentes com manual, agentes com histórico longo e RAG com documentos fixos, o prefixo é a maior parte do prompt.'],
  ['A regra que explica tudo','É um cache de <b>prefixo</b>: qualquer byte diferente na posição N invalida tudo depois de N. Estável primeiro, variável no fim.'],
  ['O que quebra sem avisar','Data/hora no system, tools em ordem variável, JSON sem ordem de chaves, um espaço a mais, breakpoint depois da pergunta, TTL vencido, prompt abaixo do mínimo. Nada dá erro: a conta só fica maior.'],
  ['Como saber','Os campos <code>usage</code> da resposta: lido do cache, gravado e processado sem cache. Sem olhar esses números, cache é fé.'],
  ['O palco','Os quatro blocos do prompt na ordem de renderização (Tools → System → Docs → Pergunta) vão para a API, que procura o prefixo no Cache e manda só o resto para o Prefill. O nó usage mostra o que foi lido.']]},
labIntro:'Mexa nos controles: ordem, breakpoint, invalidadores, TTL, intervalo entre pedidos. O arquivo ao lado mostra a requisição montada. Abaixo, o usage da última chamada e onde o prefixo divergiu da anterior.',

context:[
 {titulo:'Sem cache: o manual é lido toda vez',cfg:{bp:0},texto:'O assistente de uma loja fictícia manda 7,2 mil tokens estáveis (tools, instruções e manual) e uma pergunta de 150. Sem <code>cache_control</code>, cada chamada passa tudo pelo prefill.',olhe:'o Prefill com 7,4k tokens em toda requisição e a janela vermelha.',foco:['prefill','api']},
 {titulo:'Breakpoint no fim dos documentos',cfg:{bp:2},texto:'Um <code>cache_control</code> no último bloco estável. A primeira chamada grava (violeta); as seguintes leem o prefixo e só a pergunta vai ao prefill.',olhe:'“Lido do cache” subindo e o custo caindo para perto de 10–20% (ilustrativo).',foco:['api','cache']},
 {titulo:'Um relógio no system',cfg:{bp:2,relogio:true},texto:'Alguém coloca “Agora: 07/12 14:35” no system “para o modelo saber a data”. O prefixo muda a cada minuto: toda chamada grava uma entrada nova e nenhuma lê. Pior que sem cache: paga a gravação sem nunca ler.',olhe:'o custo passando de 100% e o System em alerta.',foco:['system','cache']},
 {titulo:'Tráfego espaçado: o TTL vence',cfg:{gap:20},texto:'Prompt certo, mas os pedidos chegam a cada 20 minutos. A entrada de 5 minutos expira antes do próximo: grava de novo toda vez.',olhe:'a causa “expirou” na leitura do lab e o custo acima de 100%.',foco:['cache','app']},
 {titulo:'Recuperação: TTL de 1 hora',cfg:{gap:20,ttl1h:true},texto:'Com <code>"ttl": "1h"</code>, a gravação custa mais, mas cada leitura renova o prazo. Pedidos a cada 20 minutos voltam a ler. Para pedidos a cada poucos minutos, o TTL de 5 min já basta e é mais barato.',olhe:'a janela voltando ao azul depois de uma gravação.',foco:['cache']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../prompt-contexto/">Prompt e contexto</a> (partes de um prompt, context engineering) e <a href="../llmops/">LLMOps</a> (custo, latência, cache semântico). <b>Este lab não ensina</b> cache semântico de respostas, KV cache de servidores locais nem a escolha de modelo. <b>Propriedade a preservar:</b> o conteúdo estável é lido do cache em toda chamada que pode lê-lo, e você consegue provar isso pelos campos de uso.</p>'],
  ['Por que reprocessar custa','<p>O modelo gera texto um token por vez, mas antes precisa “ler” o prompt: o <b>prefill</b>. Para cada token do prompt e em cada camada, ele calcula chaves e valores (KV) que a atenção usa depois. Esse trabalho cresce com o tamanho do prompt e aparece em dois lugares: no custo de entrada e no tempo até o primeiro token.</p><p>Se o prompt começa sempre com as mesmas instruções e os mesmos documentos, recalcular isso toda vez é desperdício. O cache guarda esse processamento para o prefixo.</p>'],
  ['Por que só prefixo, e byte a byte','<p>A atenção é <b>causal</b>: o token N só olha para os tokens antes dele. Logo, o processamento do começo não depende do fim, e pode ser reaproveitado se o começo for idêntico. Mas se um byte muda na posição N, todos os tokens depois de N “viram” algo diferente e precisam ser recalculados.</p><p>Consequência prática: a ordem do prompt é uma decisão de custo. Estável primeiro (tools, instruções, documentos fixos), variável no fim (pergunta, dados do pedido, data/hora).</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “uma requisição com cache”.</li><li>Lab: quebre com cada preset e leia o usage.</li><li>Passos “medir e depurar” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Sem cache (não marcar nada)','O começo do prompt muda a cada chamada; tráfego raro (gaps maiores que o TTL sem como aquecer); prompt abaixo do mínimo cacheável.','Há um prefixo grande e repetido entre chamadas próximas.','Zero complexidade e zero prêmio de gravação, mas paga o prefill inteiro sempre.'],
   ['Breakpoint no fim do conteúdo estável, TTL de 5 min','Pedidos que compartilham o prefixo chegam com menos de 5 minutos entre si (chat ativo, agente em loop, API com tráfego contínuo).','O começo muda por pedido, ou o intervalo típico passa de 5 minutos.','Leitura muito mais barata que a entrada normal; a primeira chamada paga um prêmio de gravação. Exige prompt estável e disciplina de montagem.'],
   ['TTL de 1 hora','Intervalos de 5 a 60 minutos entre pedidos (usuário que volta depois de 20 min, tarefa lateral longa).','Tráfego contínuo: o TTL de 5 min já se renova sozinho e grava mais barato.','Gravação mais cara (cerca de 2× a entrada, contra ~1,25× no TTL padrão, segundo a doc); precisa de mais leituras para se pagar.'],
   ['Aquecer (max_tokens: 0)','A latência do primeiro pedido importa (chat, voz) e há um momento antes do tráfego (subida, deploy); ou manter a entrada viva em pausas com leituras baratas.','Tráfego contínuo (o próprio tráfego aquece); muitos prefixos especulativos; pausas longas com TTL curto (muitos pings).','Troca uma gravação agora por menor latência depois; pings periódicos custam leituras.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Invalidador silencioso','<p><b>Como acontece:</b> data/hora, id de requisição ou nome do usuário no system; tools montadas a partir de um set; <code>json.dumps</code> sem <code>sort_keys</code>; seções condicionais no system. <b>Impacto:</b> toda chamada grava e nenhuma lê; o custo fica <b>acima</b> do sem cache, sem nenhum erro. <b>Detecção:</b> <code>cache_read_input_tokens</code> zerado em chamadas repetidas; diff do corpo de duas requisições seguidas. <b>Recuperação:</b> mover o dado variável para depois do último breakpoint (ou para a mensagem), ordenar tools e chaves.</p>'],
   ['Breakpoint depois da parte variável','<p>Marcar o último bloco quando ele é a pergunta faz cada chamada gravar uma entrada única. Assinatura: <code>cache_creation_input_tokens</code> alto em toda chamada e leitura que nunca cobre o prefixo compartilhado. Correção: breakpoint no fim do conteúdo compartilhado.</p>'],
   ['TTL vencido e tráfego em rajadas','<p>Com pedidos espaçados além do TTL, toda chamada é um miss com gravação. Escolha o TTL pelo intervalo entre inícios de pedidos que compartilham o prefixo, ou aqueça antes de vencer. Lembre: o prazo conta do início da requisição, e uma geração longa consome parte dele.</p>'],
   ['Custo operacional','<p>Monitorar a fração lida do cache por rota (alerta quando cair), registrar <code>usage</code> em log estruturado, um teste de integração que confere leitura &gt; 0 na segunda chamada idêntica e revisão de qualquer mudança na montagem do prompt. Caches são isolados (por workspace na API da Anthropic) e por modelo: trocar de modelo ou dividir o tráfego entre workspaces começa do zero.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual configuração preserva a leitura do prefixo sem pagar a mais? Pense antes de abrir.',itens:[
   ['Chat de suporte com manual de 20k tokens; usuários ativos mandam mensagens a cada 1–2 minutos.','Breakpoint no fim do manual, TTL de 5 min','O tráfego renova o prazo sozinho; TTL de 1 h só encareceria a gravação.'],
   ['Ferramenta interna usada por um analista a cada ~25 minutos com o mesmo relatório de 30k tokens.','TTL de 1 hora','Intervalos entre 5 e 60 minutos são a faixa em que a gravação mais cara se paga.'],
   ['Classificador que recebe um texto diferente por chamada, com instrução de 200 tokens.','Sem cache','O prefixo comum é pequeno (talvez abaixo do mínimo) e o resto muda sempre: não há o que reaproveitar.'],
   ['Assistente de voz que sobe às 8h e não pode ter o primeiro pedido lento.','Aquecer na subida (max_tokens: 0)','Grava o prefixo antes do tráfego; o primeiro usuário já lê do cache.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Fatos da API da Anthropic usados no lab',head:['Fato','Detalhe'],rows:[
  ['Ordem de renderização','<code>tools</code> → <code>system</code> → <code>messages</code>. Mudar tools invalida tudo depois delas.'],
  ['Marcação','<code>"cache_control": {"type": "ephemeral"}</code> no bloco; <code>"ttl": "1h"</code> opcional. Até 4 breakpoints por requisição. Há também <code>cache_control</code> no nível da requisição (automático).'],
  ['TTL','5 minutos por padrão ou 1 hora. Leitura renova o prazo sem custo extra; o prazo conta do início da requisição.'],
  ['Mínimo','Depende do modelo; abaixo dele não cacheia e não dá erro.'],
  ['Campos de uso','<code>cache_read_input_tokens</code>, <code>cache_creation_input_tokens</code>, <code>input_tokens</code> (só o restante).'],
  ['Concorrência','A entrada só pode ser lida depois que a primeira resposta começa a ser transmitida: N pedidos paralelos e frios pagam N vezes.'],
  ['Aquecer','Requisição com <code>max_tokens: 0</code> roda o prefill e grava o cache sem gerar saída, com os mesmos parâmetros do tráfego real.']],nota:'Fonte: documentação de prompt caching da Anthropic, consultada em dez/2026. Preços e mínimos por modelo mudam: confira a página oficial antes de calcular economia real.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Prompt caching × cache semântico','Prompt caching reaproveita o <b>processamento</b> de um prefixo; a resposta é gerada de novo. Cache semântico (lab LLMOps) devolve uma <b>resposta antiga</b> para pergunta parecida.'],
  ['Prompt caching × KV cache local','O KV cache dentro de uma geração existe sempre. O prompt caching guarda o do prefixo <b>entre</b> requisições, no provedor, com TTL.'],
  ['“Está cacheado” × “está lendo”','Gravar não é economizar. Só <code>cache_read_input_tokens</code> mostra economia.'],
  ['Prompt parecido × prompt idêntico','Um espaço, uma vírgula ou uma chave JSON fora de ordem já é outro prefixo.']]}],

passosCfg:{},
passos:[
 {titulo:'Uma requisição com cache',intro:'Do prompt montado à resposta, com o que muda entre a primeira e a segunda chamada.',passos:fl([
  ['Montar em ordem de estabilidade','Tools (fixas, ordenadas), instruções congeladas, documentos estáveis. A pergunta vai por último, na mensagem do usuário.',null],
  ['Marcar o breakpoint','O <code>cache_control</code> vai no último bloco <b>compartilhado</b>: o manual. Não na pergunta.',CODE_REQ],
  ['A API procura o prefixo','Ela compara o começo do prompt até o breakpoint (e posições anteriores marcadas) com entradas válidas do seu workspace e modelo.',null],
  ['Primeira chamada: grava','Não há entrada: o prefixo inteiro passa pelo prefill e é gravado (prêmio de gravação). O usage mostra <code>cache_creation_input_tokens</code> alto.',null],
  ['Segunda chamada: lê','Mesmo prefixo, pergunta nova. O prefixo vem do cache; só a pergunta passa pelo prefill. O prazo do TTL é renovado.',null],
  ['Ler o usage','A resposta diz o que aconteceu. A soma dos três campos é o tamanho do prompt.',CODE_USAGE]],
  [{foco:['tools','system','docs','pergunta'],caminho:['docs','app']},{foco:['docs','api'],caminho:['app','api']},{foco:['api','cache'],caminho:['api','cache']},{foco:['prefill','cache'],caminho:['api','prefill'],tipo:'mid'},{foco:['cache','prefill'],caminho:['cache','api','prefill']},{foco:['usage'],caminho:['prefill','resposta','usage']}])},
 {titulo:'Medir e depurar',intro:'Quando a leitura do cache cai, o problema quase sempre está na montagem do prompt.',passos:fl([
  ['Sintoma','<code>cache_read_input_tokens</code> zerado em chamadas com o “mesmo” prompt, ou gravação alta em toda chamada.',null],
  ['Diff de duas requisições','Logue o corpo de duas chamadas seguidas (sem os marcadores) e compare. A primeira divergência no trecho que deveria ser igual é o invalidador.',null],
  ['Corrigir o determinismo','Tools em ordem fixa e JSON com chaves ordenadas. Data, id e nome do usuário saem do system e vão para depois do último breakpoint.',CODE_TOOLS],
  ['Escolher o TTL pelo intervalo','Menos de 5 min entre pedidos: padrão. Entre 5 e 60: TTL de 1 h. Mais que isso: aquecer de propósito ou aceitar o miss.',null],
  ['Aquecer quando a primeira resposta importa','<code>max_tokens: 0</code> grava o prefixo sem gerar saída. O breakpoint fica no último bloco compartilhado, não na mensagem de aquecimento.',CODE_WARM],
  ['Vigiar, não conferir uma vez','A falha típica é regressão: alguém muda a montagem meses depois. Um teste que exige leitura &gt; 0 na segunda chamada e um alerta na fração lida pegam isso.',null]],
  [{foco:['usage']},{foco:['system','tools'],caminho:['system','app']},{foco:['tools'],caminho:['tools','app']},{foco:['cache']},{foco:['app','cache'],caminho:['app','api','cache'],tipo:'mid'},{foco:['usage'],caminho:['resposta','usage']}])}],

cenarios:[
 Q('Configuração padrão: breakpoint no fim dos docs, pedidos a cada 2 min. Da segunda requisição em diante, o que o usage mostra?',['Gravação alta toda vez','Leitura de ~7,2k tokens e só ~150 sem cache','Tudo em input_tokens','Leitura de 7,4k, incluindo a pergunta'],1,
  'A primeira grava; as seguintes leem o prefixo estável e só a pergunta passa pelo prefill. A pergunta nunca vem do cache: ela muda.',
  {titulo:'Caminho feliz',situacao:'Prompt estável, breakpoint certo, tráfego contínuo.',skill:'prefill',setup:{},rotulo:'caminho feliz',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>{const u=P.s.ult;return u?`Última: lido ${u.read}, gravado ${u.write}, sem cache ${u.inp}.`:'—'},
   erros:['Achar que a pergunta também é cacheada.','Esperar leitura já na primeira chamada.']}),
 Q('Alguém põe “Agora: {data e hora}” no começo do system. O custo de entrada fica…',['Igual ao com cache','Igual ao sem cache','Maior que sem cache','Menor, porque o resto é igual'],2,
  'O prefixo muda a cada minuto: cada chamada paga a gravação (~1,25× a entrada, na doc) e nunca lê. Pior que não marcar nada.',
  {titulo:'Relógio no system',situacao:'Data/hora interpolada no system prompt.',skill:'invalidadores',setup:{relogio:true},rotulo:'data/hora no system',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>`Custo das últimas: ${pct(custoRel(ult(P,10)),1)}% do sem cache; lido ${pct(taxa(ult(P,10)),1)}%.`,
   erros:['Achar que só a linha da data é reprocessada.','Concluir que “cache não funciona” em vez de procurar o invalidador.']}),
 Q('Deploy troca o system da v1 para a v2, que só tem um espaço a mais no fim. O que acontece?',['Nada, é o mesmo texto','Um miss com gravação e depois volta a ler','Nunca mais lê','Erro de validação'],1,
  'Um byte diferente é outro prefixo. Na primeira chamada da v2 não há entrada: grava. As seguintes leem a nova. Mudar o prompt tem custo de reaquecimento, mas não é um invalidador permanente.',
  {titulo:'Um espaço a mais',situacao:'Nova versão do system com um espaço extra acabou de subir; o cache só tem entradas da v1. No Lab, mova o controle “Versão do system” com o palco rodando para ver a mesma coisa ao vivo.',skill:'invalidadores',setup:{versao:2},rotulo:'system v2 no ar',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>{const h=ult(P,10);return `Causas recentes: ${h.slice(-4).map(r=>r.causa).join(' → ')}.`},
   erros:['Achar que espaços são ignorados.','Confundir mudança pontual de versão com invalidador por requisição.']}),
 Q('A pergunta é colocada antes dos documentos e o breakpoint continua no fim dos docs. O que acontece?',['Igual: o breakpoint está nos docs','Toda chamada grava e nenhuma lê','Lê só as tools','A API reordena sozinha'],1,
  'Com a pergunta antes dos docs, o “fim dos docs” vem depois da parte variável. O prefixo até o breakpoint é único a cada chamada.',
  {titulo:'Ordem invertida',situacao:'Pergunta entre as instruções e os documentos.',skill:'ordem',setup:{ordem:false},rotulo:'pergunta antes dos docs',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>`Lido ${pct(taxa(ult(P,10)),1)}%; custo ${pct(custoRel(ult(P,10)),1)}% do sem cache.`,
   erros:['Achar que o breakpoint “seleciona” só os docs.','Esperar que a API reordene blocos.']}),
 Q('As tools vêm de um set e saem em ordem diferente a cada chamada. Quanto do prompt perde o cache?',['Só as tools','Tudo: tools são renderizadas primeiro','Só a pergunta','Nada: a API ordena as tools'],1,
  'Tools ficam no começo do prompt (tools → system → messages). Mudou a ordem, mudou o prefixo inteiro.',
  {titulo:'Tools em ordem variável',situacao:'Lista de tools montada a partir de um set.',skill:'invalidadores',setup:{toolsVar:true},rotulo:'tools variáveis',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>`Lido ${pct(taxa(ult(P,10)),1)}%; reprocessados ${P.c.reproc||0}.`,
   erros:['Achar que mudar só as tools afeta só as tools.']}),
 Q('Pedidos a cada 20 minutos, TTL de 5 min. Qual a melhor correção?',['Aumentar o prompt','TTL de 1 hora','Aquecer a cada 4 min','Tirar o cache_control'],1,
  'Entre 5 e 60 minutos de intervalo, o TTL de 1 h se paga: grava mais caro uma vez e cada leitura renova. Aquecer a cada 4 min funciona, mas paga 4 leituras extras por intervalo.',
  {titulo:'Tráfego espaçado',situacao:'Mesmo prompt, pedidos a cada 20 min.',skill:'ttl',setup:{gap:20},rotulo:'a cada 20 min',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>`Causa da última: ${(P.s.ult||{}).causa||'—'}; custo ${pct(custoRel(ult(P,10)),1)}%.`,
   erros:['Achar que o TTL conta a partir da última gravação, não do último uso.','Aquecer com intervalo maior que o TTL.']}),
 Q('Prompt de ~2,2k tokens num modelo com mínimo cacheável de 4.096. O que a API faz com o cache_control?',['Erro 400','Cacheia mesmo assim','Ignora em silêncio: gravado = 0','Cacheia só metade'],2,
  'Abaixo do mínimo não há erro: o usage só mostra gravação e leitura zeradas. Quem não olha o usage acha que está cacheando.',
  {titulo:'Prompt curto, mínimo alto',situacao:'1k de docs, mínimo de 4.096 tokens (ilustrativo).',skill:'medir',setup:{docs:1,min:3},rotulo:'abaixo do mínimo',
   ate:P=>(P.c.req||0)>=3,tempo:16,resultado:P=>{const u=P.s.ult;return u?`Gravado ${u.write}, lido ${u.read}: nada foi cacheado.`:'—'},
   erros:['Esperar um erro quando o cache não acontece.','Inflar o prompt só para passar do mínimo sem medir o custo.']})],

skills:[
 {id:'prefill',nome:'Por que reprocessar custa e onde marcar',curto:'Prefill',
  main:Q('Sem nenhum <code>cache_control</code>, com o mesmo manual em toda chamada, o que o prefill processa a cada pedido?',['Só a pergunta','O prompt inteiro (~7,4k tokens)','Só o que mudou desde o último pedido'],1,'Sem breakpoint, nada é gravado nem lido.',
   {setup:{bp:0},rotulo:'sem cache_control',ate:P=>(P.c.req||0)>=2,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Prefill da última: ${u.inp+u.write} tokens.`:'—'}}),
  nar:Q('Por que o modelo precisa “ler” o prompt de novo a cada chamada?',['Porque cada requisição é independente: o prefill recalcula as chaves e valores de todos os tokens','Porque o modelo esquece o treino','Por causa da temperatura'],0,'Cada chamada é nova; sem cache, o prefill recomeça do zero.'),
  devil:Q('“Ponha o cache_control no último bloco, assim pega tudo.” Se o último bloco for a pergunta, isso economiza?',['Sim, cacheia mais','Não: cada chamada grava um prefixo único que ninguém lê','Só com TTL de 1 h'],1,'O breakpoint vai no fim do conteúdo compartilhado.'),
  explica:'O <b>prefill</b> processa todos os tokens do prompt (em cada camada, chaves e valores da atenção). Sem cache, isso se repete inteiro a cada chamada. O cache guarda o processamento de um <b>prefixo</b> até o <code>cache_control</code>. Marque o <b>último bloco compartilhado</b> (fim dos documentos), não a parte que muda.',
  reteste:Q('Num chat com histórico crescendo, onde faz sentido o breakpoint?',['Na primeira mensagem, para sempre','No último bloco da conversa até agora, que vira prefixo da próxima chamada','Em nenhum lugar'],1,'Em conversa, o histórico anterior é o prefixo da próxima chamada.'),
  tarefa:{texto:'O assistente manda o manual inteiro em toda chamada e nada é cacheado. Faça as <b>8 últimas requisições</b> lerem o prefixo estável do cache.',setup:{bp:0},
   check:P=>todosOk(P,8),dica:'Onde termina a parte que é igual em todas as chamadas?',ok:'Breakpoint no fim do conteúdo compartilhado: só a pergunta passa pelo prefill.'}},
 {id:'ordem',nome:'Ordenar o prompt por estabilidade',curto:'Ordem',
  main:Q('A pergunta foi colocada antes dos documentos. Com o breakpoint no fim dos docs, o que acontece?',['Lê os docs do cache','Toda chamada grava e nenhuma lê','Lê tudo menos a pergunta'],1,'O fim dos docs agora vem depois da parte variável.',
   {setup:{ordem:false},rotulo:'pergunta antes dos docs',ate:P=>(P.c.req||0)>=3,tempo:14,resultado:P=>`Lido ${pct(taxa(ult(P,10)),1)}%.`}),
  nar:Q('Dois prompts: [instruções, docs, pergunta A] e [instruções, docs, pergunta B]. Até onde eles são iguais?',['Até o fim das instruções','Até o fim dos docs','São diferentes desde o começo'],1,'O prefixo comum vai até o último byte igual.'),
  devil:Q('“A ordem não importa, o modelo entende igual.” Para o cache, procede?',['Procede','Não: o cache só reaproveita prefixo; o variável tem de ir no fim','Só para tools'],1,'Para a qualidade da resposta talvez não mude; para o cache, muda tudo.'),
  explica:'Cache de prefixo exige que o <b>estável venha primeiro</b>: tools, instruções congeladas, documentos fixos. O <b>variável vai no fim</b>: pergunta, dados do pedido, data. A API renderiza <code>tools → system → messages</code>; organize o conteúdo respeitando isso.',
  reteste:Q('Onde colocar o nome do usuário logado?',['No começo do system','Depois do último breakpoint, por exemplo na mensagem do usuário','Nas tools'],1,'Dado por usuário no começo cria um prefixo por usuário.'),
  tarefa:{texto:'Mantendo os <b>documentos (≥ 6k)</b>, faça as <b>8 últimas requisições</b> lerem o prefixo estável.',setup:{ordem:false},restricao:c=>c.docs>=6,
   check:P=>todosOk(P,8),dica:'O que deveria ser igual entre duas chamadas está mesmo antes do que muda?',ok:'Estável primeiro, variável no fim: o prefixo comum vai até o fim dos docs.'}},
 {id:'invalidadores',nome:'Caçar invalidadores silenciosos',curto:'Invalidadores',
  main:Q('Data/hora no system e tools vindas de um set. O que o usage mostra em chamadas seguidas?',['Leitura alta','Gravação toda vez e leitura zero','Erro de cache'],1,'Cada chamada tem um prefixo novo.',
   {setup:{relogio:true,toolsVar:true},rotulo:'dois invalidadores',ate:P=>(P.c.req||0)>=3,tempo:14,resultado:P=>`Lido ${pct(taxa(ult(P,10)),1)}%; custo ${pct(custoRel(ult(P,10)),1)}% do sem cache.`}),
  nar:Q('A data está só na última linha do system, depois das instruções. Os documentos (que vêm depois do system) ainda são lidos do cache?',['Sim, a data é só uma linha','Não: tudo depois do byte que mudou é invalidado','Depende do modelo'],1,'Prefixo: depois da divergência, nada se aproveita.'),
  devil:Q('Você tirou a data e ordenou as tools. Um deploy muda o system com um espaço a mais. Você voltou a ter um invalidador?',['Sim, igual ao relógio','Não: é um miss único na primeira chamada; depois volta a ler','Sim, até o TTL vencer'],1,'Invalidador é o que muda a cada chamada; versão nova é reaquecimento.'),
  explica:'Invalidadores comuns: <b>data/hora</b> ou id no system, <b>tools em ordem variável</b>, <b>JSON sem ordem de chaves</b>, seções condicionais. Tudo depois do primeiro byte diferente é reprocessado, e o custo fica <b>maior</b> que sem cache (paga gravação sem leitura). Detecte pelo usage e por diff de duas requisições; corrija movendo o variável para o fim e tornando a serialização determinística.',
  reteste:Q('Qual destes NÃO invalida o cache a cada chamada?',['<code>datetime.now()</code> no system','Tools ordenadas por nome','<code>json.dumps(d)</code> de um dict montado em ordem variável'],1,'Ordem fixa gera os mesmos bytes.'),
  tarefa:{texto:'O prompt tem data/hora no system e tools em ordem variável. Faça as <b>8 últimas requisições</b> lerem o prefixo estável.',setup:{relogio:true,toolsVar:true},
   check:P=>todosOk(P,8),dica:'Procure o que muda de uma chamada para outra no começo do prompt. São duas coisas.',ok:'Prefixo determinístico: mesmos bytes, mesma entrada de cache.'}},
 {id:'ttl',nome:'TTL e aquecimento',curto:'TTL',
  main:Q('Pedidos a cada 20 minutos, TTL padrão de 5 min. O que acontece?',['Lê sempre','Expira entre pedidos: grava de novo toda vez','Erro de TTL'],1,'A entrada morre 5 min depois do último uso.',
   {setup:{gap:20},rotulo:'a cada 20 min',ate:P=>(P.c.req||0)>=3,tempo:14,resultado:P=>`Causa da última: ${(P.s.ult||{}).causa||'—'}.`}),
  nar:Q('Pedidos a cada 2 minutos, TTL de 5 min. A entrada expira em algum momento?',['Sim, 5 min depois de gravada','Não: cada leitura renova o prazo','Sim, a cada hora'],1,'Leitura renova o TTL sem custo extra.'),
  devil:Q('“Vou pôr TTL de 1 h em tudo, por garantia.” Bom para um chat com mensagens a cada minuto?',['Sim, nunca expira','Não: o TTL de 5 min já se renova, e a gravação de 1 h custa mais','Indiferente'],1,'TTL longo só se paga quando o intervalo passa de 5 minutos.'),
  explica:'O TTL padrão é de <b>5 minutos</b> e cada leitura o renova. Escolha pelo <b>intervalo entre inícios de pedidos</b> que compartilham o prefixo: até 5 min, padrão; de 5 a 60, <code>"ttl": "1h"</code>; além disso, aqueça de propósito ou aceite o miss. <b>Aquecer</b> com <code>max_tokens: 0</code> grava (ou renova) sem gerar saída.',
  reteste:Q('Uma geração leva 4 minutos e o próximo turno começa logo depois. Com TTL de 5 min, quanto tempo sobra?',['5 min','Cerca de 1 min: o prazo conta do início da requisição','10 min'],1,'Geração longa consome o TTL.'),
  tarefa:{texto:'Os pedidos chegam a <b>cada 20 minutos</b> (não dá para mudar o tráfego). Faça as <b>6 últimas requisições</b> lerem o prefixo do cache.',setup:{gap:20},restricao:c=>c.gap>=20,
   check:P=>todosOk(P,6),dica:'Ou a entrada vive mais, ou alguém a mantém viva entre os pedidos.',ok:'Entrada viva entre pedidos. Compare o custo das duas soluções no contador: TTL de 1 h costuma sair mais barato que pings a cada 4 min.'}},
 {id:'medir',nome:'Medir pelos campos de uso',curto:'Medir',
  main:Q('O usage mostra <code>cache_creation_input_tokens</code> ≈ 7,4k em toda chamada e <code>cache_read_input_tokens</code> = 0. Diagnóstico mais provável?',['Cache funcionando','O prefixo até o breakpoint muda a cada chamada (breakpoint após a parte variável ou invalidador)','TTL de 1 h'],1,'Gravação constante sem leitura é a assinatura de prefixo único.',
   {setup:{bp:3},rotulo:'breakpoint no último bloco',ate:P=>(P.c.req||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Gravado ${u.write}, lido ${u.read}.`:'—'}}),
  nar:Q('Como calcular o tamanho total do prompt a partir do usage?',['Só <code>input_tokens</code>','<code>input_tokens</code> + gravado + lido','Lido − gravado'],1,'<code>input_tokens</code> é só o restante sem cache.'),
  devil:Q('“Gravou tokens no cache, então estou economizando.” Certo?',['Certo','Não: gravar custa mais que a entrada normal; economia só aparece em leitura','Certo se o TTL for 1 h'],1,'Gravação sem leitura é prejuízo.'),
  explica:'Leia três campos: <code>cache_read_input_tokens</code> (economia), <code>cache_creation_input_tokens</code> (prêmio de gravação) e <code>input_tokens</code> (restante). Assinaturas: <b>leitura cresce e gravação é pequena</b> = saudável; <b>gravação alta sempre e leitura zero</b> = prefixo muda (breakpoint no lugar errado ou invalidador); <b>tudo zero com cache_control</b> = abaixo do mínimo. Monitore a fração lida por rota.',
  reteste:Q('Gravado = 0 e lido = 0 com <code>cache_control</code> presente, sem erro. Causa provável?',['Prefixo abaixo do mínimo cacheável do modelo','TTL vencido','Tools ordenadas'],0,'Abaixo do mínimo, a API ignora em silêncio.'),
  tarefa:{texto:'O usage mostra gravação alta em toda chamada e leitura zero. Mantendo os documentos (≥ 6k), faça a fração <b>lida do cache passar de 80%</b> nas <b>10 últimas</b> requisições.',setup:{bp:3},restricao:c=>c.docs>=6,
   check:P=>{const h=ult(P,10);return h.length>=10&&taxa(h)>=.8},dica:'Qual parte do prompt está dentro do prefixo marcado e muda a cada chamada?',ok:'A leitura cobre o prefixo compartilhado; a gravação aparece só na primeira chamada.'}},
 {id:'decidir',nome:'Decidir quando o cache compensa',curto:'Decidir',
  main:Q('Um pedido a cada 90 minutos, TTL de 5 min. O custo de entrada com cache fica…',['Menor que sem cache','Acima de 100% do sem cache: paga a gravação e nunca lê','Igual'],1,'Toda chamada grava; nenhuma lê.',
   {setup:{gap:90},rotulo:'a cada 90 min',ate:P=>(P.c.req||0)>=3,tempo:14,resultado:P=>`Custo ${pct(custoRel(ult(P,10)),1)}% do sem cache.`}),
  nar:Q('Com TTL de 5 min, por que aquecer a cada 4 min durante 90 min de pausa sai caro?',['Porque são ~22 leituras por pausa','Porque o aquecimento gera saída','Porque o aquecimento invalida o cache'],0,'Cada ping é uma leitura cobrada.'),
  devil:Q('“Cache sempre economiza.” Concorda?',['Sim','Não: com prefixo variável, tráfego raro ou prompt curto, ele custa mais ou não acontece','Sim, se for TTL de 1 h'],1,'Gravação tem prêmio; só leitura economiza.'),
  explica:'O cache compensa quando há <b>leituras suficientes</b> para pagar a gravação. Com intervalos maiores que o TTL, cada chamada é gravação pura (custo acima do sem cache). Opções: <b>não marcar</b> (custo igual ao sem cache, sem surpresa), ou manter a entrada viva com <b>TTL de 1 h + aquecimento</b> pouco antes de vencer. Pings com TTL curto em pausas longas custam mais que economizam.',
  reteste:Q('Prompt de 300 tokens que muda inteiro a cada chamada. Cache?',['Sim, TTL de 1 h','Não: não há prefixo comum para reaproveitar','Sim, com aquecimento'],1,'Sem prefixo comum, só prêmio de gravação.'),
  tarefa:{texto:'Um job roda a <b>cada 90 minutos</b>. Hoje o custo de entrada está <b>acima</b> do sem cache. Deixe as <b>6 últimas</b> requisições com custo <b>≤ 100%</b> do sem cache, sem mudar o intervalo.',setup:{gap:90},restricao:c=>c.gap>=90,
   check:P=>{const h=ult(P,6);return h.length>=6&&custoRel(h)<=1.001},dica:'Há duas saídas honestas: desistir do cache, ou manter a entrada viva de um jeito barato. Pings a cada 4 min não são baratos.',ok:'Você parou de pagar gravação sem leitura. Se escolheu TTL de 1 h + aquecimento, compare: um ping por pausa sai bem mais barato que reprocessar tudo.'}}],

diagnostico:[
 Q('Duas chamadas com o mesmo system e perguntas diferentes. O que o cache pode reaproveitar?',['Nada','O processamento do começo idêntico (prefixo)','A resposta anterior','Não sei'],1,'',{skill:'prefill'}),
 Q('Para o cache, onde deve ficar a pergunta do usuário?',['No começo','No fim, depois do conteúdo estável','Tanto faz','Não sei'],1,'',{skill:'ordem'}),
 Q('<code>datetime.now()</code> no começo do system prompt…',['Não afeta o cache','Invalida o cache a cada chamada','Melhora o cache','Não sei'],1,'',{skill:'invalidadores'}),
 Q('Qual campo da resposta mostra economia de cache?',['<code>input_tokens</code>','<code>cache_read_input_tokens</code>','<code>cache_creation_input_tokens</code>','Não sei'],1,'',{skill:'medir'}),
 Q('Pedidos a cada 20 minutos com TTL de 5 min…',['Leem sempre do cache','Expiram e gravam de novo','Dão erro','Não sei'],1,'',{skill:'ttl'})],

final:{pergunta:Q('Palco: data/hora no system, pergunta antes dos docs, breakpoint no último bloco e pedidos a cada 20 min. Qual o conjunto mínimo de correções?',['Só o TTL de 1 h','Tirar a data do system, pergunta no fim, breakpoint no fim dos docs e TTL de 1 h','Só aquecer a cada 4 min','Desligar o cache'],1,'Cada problema invalida o cache por um motivo diferente: prefixo instável (data), ordem, breakpoint após a parte variável e TTL curto para o intervalo. Sem os quatro, a leitura não acontece ou não se paga.',
  {setup:{relogio:true,ordem:false,bp:3,gap:20},rotulo:'cache que só grava',tempo:6}),
 tarefa:{texto:'Recupere o cache sem mudar o tráfego (<b>20 min</b> entre pedidos) nem tirar documentos (<b>≥ 6k</b>): as <b>8 últimas</b> requisições devem ler o prefixo estável <b>e</b> o custo de entrada delas deve ficar em <b>≤ 30%</b> do sem cache.',
  setup:{relogio:true,ordem:false,bp:3,gap:20},restricao:c=>c.gap>=20&&c.docs>=6,
  check:P=>{const h=ult(P,8);return todosOk(P,8)&&custoRel(h)<=.3},
  dica:'Comece pelo que torna o prefixo único a cada chamada; depois veja onde está o breakpoint; por fim, faça a entrada sobreviver ao intervalo do jeito mais barato.',
  ok:'Prefixo determinístico, estável primeiro, breakpoint no fim do compartilhado e TTL escolhido pelo intervalo: a leitura cobre o prefixo e o custo cai.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · A conta que subiu depois de “ligar o cache”','<p><b>Contexto.</b> Um time marcou <code>cache_control</code> no system de um assistente. <b>Problema.</b> A conta de entrada subiu. <b>Investigação.</b> O usage mostrava gravação em toda chamada e leitura zero. O diff de duas requisições revelou “Data: {agora}” na primeira linha do system.</p><ol><li>Mover a data para a mensagem do usuário.</li><li>Teste de integração: segunda chamada idêntica precisa ter leitura &gt; 0.</li><li>Alerta na fração lida por rota.</li></ol><p><b>Aprendizado.</b> Cache mal montado custa mais que nenhum cache.</p>'],
  ['Case 2 · Agente com tools de vários servidores','<p><b>Contexto.</b> Um agente agrega tools de vários servidores MCP e monta a lista a partir de um dicionário cuja ordem varia entre processos. <b>Sintoma.</b> Leitura alta em um pod, zero em outro. <b>Correção.</b> Ordenar as tools por nome e serializar o schema com chaves ordenadas. <b>Aprendizado.</b> Tools ficam no começo do prompt: qualquer variação nelas invalida tudo.</p>'],
  ['Case 3 · Analista que volta a cada meia hora','<p><b>Contexto.</b> Ferramenta interna com um relatório de 30k tokens, usada a cada ~30 minutos. <b>Problema.</b> Toda chamada gravava de novo (TTL de 5 min). <b>Decisão.</b> TTL de 1 h no breakpoint do relatório. Aquecer a cada 4 min foi descartado: muitas leituras por pausa. <b>Aprendizado.</b> O TTL se escolhe pelo intervalo entre pedidos.</p>'],
  ['Case 4 · Fan-out frio','<p><b>Contexto.</b> Um job dispara 20 chamadas paralelas com o mesmo documento. <b>Problema.</b> As 20 pagaram gravação/entrada cheia. <b>Por quê.</b> A entrada só fica legível depois que a primeira resposta começa a ser transmitida. <b>Correção.</b> Disparar uma, esperar o primeiro token e então disparar as outras 19 (ou aquecer antes).</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma no usage','Correção'],rows:[
   ['Data/hora, id ou nome no system','Gravação sempre, leitura zero','Mover para depois do último breakpoint'],
   ['Tools em ordem variável','Leitura zero ou intermitente entre instâncias','Ordenar por nome'],
   ['<code>json.dumps</code> sem <code>sort_keys</code>','Leitura intermitente','Serialização determinística'],
   ['Breakpoint na pergunta','Gravação alta sempre','Breakpoint no fim do conteúdo compartilhado'],
   ['TTL curto para tráfego espaçado','Causa “expirou”, gravação a cada pedido','TTL de 1 h ou aquecimento'],
   ['Prompt abaixo do mínimo','Gravado e lido zerados, sem erro','Aceitar sem cache ou juntar mais conteúdo estável que já seria enviado'],
   ['Trocar de modelo ou de tools no meio da conversa','Queda súbita da leitura','Manter modelo e tools fixos na rota']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['TTL de 5 min','Gravação mais barata','Expira em pausas'],['TTL de 1 h','Sobrevive a pausas de até 1 h','Gravação mais cara; precisa de mais leituras'],['Aquecer','Primeiro pedido rápido','Gravação/leituras sem tráfego real'],['Vários breakpoints','Reaproveita camadas com estabilidades diferentes','Mais pontos para manter certos (limite de 4)']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Por que o prompt caching só funciona com prefixo idêntico, e não com “qualquer trecho repetido”?',partes:[['Resposta.','A atenção é causal: o processamento de cada token depende de todos os anteriores. Um trecho repetido no meio, depois de algo diferente, tem outro contexto e precisa ser recalculado.'],['Armadilha.','Dizer que é “limitação de implementação” sem explicar a dependência dos tokens anteriores.','mid']]},
   {q:'Como você provaria, num PR, que uma mudança de prompt não quebrou o cache?',partes:[['Resposta.','Teste de integração que faz duas chamadas idênticas e exige <code>cache_read_input_tokens &gt; 0</code> na segunda; em produção, métrica da fração lida por rota com alerta.']]},
   {q:'Quando você NÃO usaria prompt caching?',partes:[['Resposta.','Quando o começo do prompt muda a cada chamada, quando o tráfego é raro e não vale aquecer, ou quando o prefixo comum fica abaixo do mínimo do modelo.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: mostre, bloco a bloco, onde dois prompts que parecem iguais divergem.','Falhas: liste os invalidadores que você procuraria num code review de montagem de prompt.','Arquiteto: desenhe a montagem de prompt de um agente com tools, documentos e histórico, com até 4 breakpoints.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Prefill · prefixo · atenção causal'],['Dependentes','cache_control · ordem de renderização · TTL · campos de uso · mínimo cacheável'],['Avançados','Vários breakpoints · aquecimento · fan-out frio · isolamento por workspace e modelo · monitoração da fração lida'],['Labs relacionados','Prompt e contexto (antes) · LLMOps (custo e latência) · LLM por dentro (atenção e KV)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Prefill','Leitura do prompt antes de gerar a saída.'],['KV','Chaves e valores da atenção calculados para cada token.'],['Breakpoint','Bloco marcado com <code>cache_control</code>.'],['TTL','Prazo de vida da entrada sem uso.'],['Miss frio','Primeira gravação de um prefixo novo.'],['Invalidador','Conteúdo que muda o prefixo a cada chamada.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://platform.claude.com/docs/en/build-with-claude/prompt-caching">Anthropic — Prompt caching</a> (consultado em dez/2026)','<a href="https://platform.claude.com/docs/en/about-claude/pricing">Anthropic — Preços</a> (multiplicadores de gravação e leitura por modelo)','Vaswani et al., “Attention Is All You Need” (2017): atenção e máscara causal no decodificador']}]
};

/* ---------- Lab livre: usage da última chamada e divergência do prefixo ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const s=palco.s,u=s.ult;const key=u?u.n+'|'+JSON.stringify(palco.cfg):'0';if(key===prev)return;prev=key;
  if(!u){out.replaceChildren(H('p','muted','Aguardando a primeira requisição.'));return}
  const usage=JSON.stringify({input_tokens:u.inp,cache_creation_input_tokens:u.write,cache_read_input_tokens:u.read},null,2);
  let dv='Primeira requisição: nada para comparar.';
  if(s.antBl&&s.ultBl){const i=s.ultBl.findIndex((b,j)=>!s.antBl[j]||s.antBl[j].k!==b.k);
   dv=i<0?'As duas últimas requisições são idênticas até o fim (improvável: a pergunta muda).':`Primeira divergência entre as duas últimas requisições: bloco <b>${i+1} (${NOME[s.ultBl[i].id]})</b>. ${s.ultBl[i].id==='Q'?'Esperado: é a pergunta.':'Tudo a partir daqui não pode vir do mesmo prefixo.'}`}
  out.replaceChildren(H('p',null,`Requisição <b>#${u.n}</b>: <b>${u.causa}</b>. ${CAUSA[u.causa]}`),codeBlock('# usage (simulado)\n'+usage),H('p',null,dv),
   H('p','muted','Ordem enviada: '+s.ultBl.map((b,j)=>(j+1)+'. '+NOME[b.id]).join(' · ')))};
 box.append(H('h3',null,'usage da última chamada'),H('p','muted','Simulação: números ilustrativos, mesma lógica de prefixo da API (blocos, breakpoint, TTL).'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
