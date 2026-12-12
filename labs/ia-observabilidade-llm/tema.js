/* Tema: Observabilidade de LLM (traces de chamadas e de agentes, atributos, custo, PII, avaliação online, alertas).
   Simulação didática: tokens, preços (u.c.), latências e notas são ILUSTRATIVOS; não chama modelo nenhum. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const fr=x=>x-Math.floor(x);
const n1=(x,d)=>(+x).toFixed(d===undefined?1:d).replace('.',',');
const PRECO={in:1,cache:.1,out:5}; /* unidades de custo (u.c.) por 1.000 tokens: ilustrativo */
const CAP=40,ALERTA_CUSTO=20,TETO_SEM_LIMITE=25,JAN=12;
const CONT=['só metadados','redigido','bruto'];
const ALR=['nenhum','só taxa de erro','erro, laço, custo e nota'];
const ALRC=['nenhum','só erro','4 regras'];
const VER=['','v1','v2','canário v1/v2'];
/* decisões determinísticas por número do trace (sem sorteio) */
const amostrado=(n,a)=>Math.floor(n*a/100)!==Math.floor((n-1)*a/100);
const ehV2=n=>fr(n*0.6180339887)<.5;
const temPii=(n,p)=>(n%10)<p/10;

function chamada(i,out,stop,ver){const inp=4000+600*i,cache=3000,ttft=.5;return {tipo:'llm',nome:'chat',i,inp,cache,out,stop,ttft,dur:ttft+out/100,ver}}
const custoReal=k=>(k.inp-k.cache)*PRECO.in/1000+k.cache*PRECO.cache/1000+k.out*PRECO.out/1000;
const custoEst=(k,sub)=>(sub?k.inp-k.cache:k.inp)*PRECO.in/1000+k.cache*PRECO.cache/1000+k.out*PRECO.out/1000;

/* monta um trace inteiro (o que o agente fez e o que a observabilidade registrou) */
function montar(c,n){
 const feat=n%3===0?'resumo':'chat',user='ABCD'[n%4],ver=c.promptV===3?(ehV2(n)?2:1):c.promptV,pii=temPii(n,c.pii),bug=c.bugLaco&&feat==='resumo';
 const spans=[{tipo:'busca',nome:'busca_trechos',dur:.3}];let fim='ok';
 if(!bug){spans.push(chamada(0,80,'tool_use',ver));spans.push({tipo:'tool',nome:'consultar_pedido',dur:c.toolLenta?5:.4,ok:true});
  const out=ver===2?600:250,stop=ver===2&&n%5===0?'max_tokens':'end_turn';spans.push(chamada(1,out,stop,ver));if(stop==='max_tokens')fim='truncado'}
 else{let i=0;for(;;){if(c.limite&&i>=c.limite){fim='limite';break}if(!c.limite&&i>=TETO_SEM_LIMITE){fim='erro';break}
   spans.push(chamada(i,80,'tool_use',ver));spans.push({tipo:'tool',nome:'ler_documento',dur:.4,ok:false});i++}}
 const llm=spans.filter(x=>x.tipo==='llm');
 const real=llm.reduce((a,k)=>a+custoReal(k),0);
 const est=c.tokens?llm.reduce((a,k)=>a+custoEst(k,c.subtraiCache),0):null;
 const lat=spans.reduce((a,x)=>a+x.dur,0);
 const por={busca:0,llm:0,tool:0};spans.forEach(x=>por[x.tipo]+=x.dur);
 const gargalo=c.spans?Object.keys(por).sort((a,b)=>por[b]-por[a])[0]:null;
 const sampled=c.amostra>0&&amostrado(n,c.amostra);
 const meta=c.escopo||sampled;
 const cont=c.conteudo>0&&sampled?CONT[c.conteudo]:null;
 const leak=c.conteudo===2&&sampled&&pii;
 const completo=fim==='ok'||fim==='truncado';
 const judged=c.evalOnline&&c.conteudo>0&&sampled&&completo;
 const score=judged?(ver===2?.62:.9)+((n%3)-1)*.02-(fim==='truncado'?.1:0):null;
 const passos=llm.length;
 const alertas=[];
 if(meta){if(c.alertas>=1&&fim==='erro')alertas.push('erro');
  if(c.alertas===2&&c.spans&&(fim==='limite'||passos>6))alertas.push('laço');
  if(c.alertas===2&&est!=null&&est>ALERTA_CUSTO)alertas.push('custo')}
 return {n,feat,user,ver,pii,bug,spans,fim,real,est,lat,gargalo,sampled,meta,cont,leak,judged,score,passos,alertas,
  attr:{spans:c.spans,tokens:c.tokens,versao:c.versao,dono:c.dono,sub:c.subtraiCache}}}

/* agregados que o painel consegue mostrar */
const ult=(P,k)=>(P.s.hist||[]).slice(-k);
function estimativa(h,filtro){if(!h.length)return null;const hh=filtro?h.filter(filtro):h;if(!hh.length)return null;
 if(hh.some(r=>r.est==null))return {sem:'tokens'};
 if(filtro&&hh.some(r=>!r.attr.dono))return {sem:'dono'};
 const real=hh.reduce((a,r)=>a+r.real,0),est=hh.filter(r=>r.meta).reduce((a,r)=>a+r.est,0);return {real,est,err:real?est/real-1:0}}
const errOk=e=>e&&e.err!=null&&Math.abs(e.err)<=.05;
function notas(P,k){const h=ult(P,k||40).filter(r=>r.judged);if(!h.length)return null;
 const m=a=>a.length?a.reduce((x,r)=>x+r.score,0)/a.length:null;
 const comV=h.filter(r=>r.attr.versao),semV=h.filter(r=>!r.attr.versao);
 const v1=comV.filter(r=>r.ver===1),v2=comV.filter(r=>r.ver===2);
 return {todas:m(h),n:h.length,v1:m(v1),n1:v1.length,v2:m(v2),n2:v2.length,mistas:semV.length}}
function culpado(P){const t=notas(P,40);if(!t)return null;
 if(t.n1>=2&&t.n2>=2){if(t.v2<t.v1-.15)return 'v2';if(t.v1<t.v2-.15)return 'v1';return 'nenhuma'}
 return null}
const txtErr=e=>!e?'—':e.sem==='tokens'?'sem tokens':e.sem==='dono'?'sem atributo':(e.err>=0?'+':'−')+Math.round(Math.abs(e.err)*100)+'%';
const pior=h=>h.reduce((a,r)=>!a||r.real>a.real?r:a,null);

function fechar(P,rec){const s=P.s,c=P.cfg;
 s.hist.push(rec);if(s.hist.length>80)s.hist.shift();s.ult=rec;
 const t=notas(P,10);
 if(rec.meta&&c.alertas===2&&rec.judged&&t&&t.n>=3&&t.todas<.8)rec.alertas.push('qualidade');
 s.culpado=culpado(P);
 P.count('tr');if(rec.leak)P.count('pii');if(rec.alertas.length){P.count('alerta');rec.alertas.forEach(a=>s.alertasPor[a]=(s.alertasPor[a]||0)+1)}
 const tone=rec.leak||rec.fim==='erro'?'fail':rec.fim==='ok'&&!rec.alertas.length?'ok':'mid';
 P.win('tr',tone);P.log('trace',{n:rec.n,feat:rec.feat,v:rec.ver,fim:rec.fim,passos:rec.passos,real:+rec.real.toFixed(2),est:rec.est==null?null:+rec.est.toFixed(2),pii:rec.leak,alertas:rec.alertas.join(',')})}

function pedido(P){const c=P.cfg,s=P.s;s.n++;const rec=montar(c,s.n);
 const llmTone=rec.fim==='erro'?'fail':rec.fim==='ok'?'ok':'mid';
 P.send('user','agente','ok',()=>{
  P.send('agente','busca','ok');
  P.send('agente','llm',llmTone,null,{ring:rec.passos>2});
  P.send('agente','tool',rec.bug?'fail':'ok',null,{ring:rec.bug});
  P.send('agente','user',rec.fim==='ok'?'ok':rec.fim==='erro'?'fail':'mid');
  P.send('agente','redacao',rec.leak?'fail':'ok',()=>P.send('redacao','coletor',rec.leak?'fail':'ok',()=>
   P.send('coletor','backend',!rec.meta?'blocked':rec.leak?'fail':rec.cont?'ok':'mid',()=>{
    if(rec.judged)P.send('backend','eval',rec.score<.8?'mid':'ok');
    fechar(P,rec);
    if(rec.alertas.length)P.send('backend','alerta','fail')})))})}

const palco={
 nodes:[
  {id:'user',label:'Usuário',x:.1,y:.16},{id:'agente',label:'Agente',x:.36,y:.16},{id:'llm',label:'LLM',x:.62,y:.16},
  {id:'busca',label:'Busca RAG',x:.1,y:.5},{id:'redacao',label:'Redação',x:.36,y:.5},{id:'tool',label:'Ferramenta',x:.62,y:.5},{id:'alerta',label:'Alertas',x:.88,y:.5},
  {id:'coletor',label:'Collector',x:.36,y:.84},{id:'backend',label:'Backend',x:.62,y:.84},{id:'eval',label:'Avaliação',x:.88,y:.84}],
 edges:[{from:'user',to:'agente'},{from:'agente',to:'busca'},{from:'agente',to:'llm'},{from:'agente',to:'tool'},
  {from:'agente',to:'redacao',dash:true},{from:'redacao',to:'coletor',dash:true},{from:'coletor',to:'backend',dash:true},
  {from:'backend',to:'eval',show:c=>c.evalOnline},{from:'backend',to:'alerta',show:c=>c.alertas>0}],
 defaults:{spans:true,tokens:true,subtraiCache:true,versao:true,dono:true,conteudo:1,amostra:30,escopo:true,evalOnline:true,alertas:2,limite:8,promptV:1,bugLaco:false,toolLenta:false,pii:20},
 controls:[
  {type:'toggle',key:'spans',label:'Spans',onTxt:'um por etapa (busca, LLM, ferramenta)',offTxt:'um só por requisição'},
  {type:'toggle',key:'tokens',label:'Atributos de uso (tokens e cache)'},
  {type:'toggle',key:'subtraiCache',label:'Fórmula de custo',onTxt:'input já inclui cache',offTxt:'soma o cache de novo'},
  {type:'toggle',key:'versao',label:'Atributos modelo e versão do prompt'},
  {type:'toggle',key:'dono',label:'Atributos feature e usuário (pseudônimo)'},
  {type:'range',key:'conteudo',label:'Conteúdo nos spans',min:0,max:2,fmt:v=>CONT[v]},
  {type:'range',key:'amostra',label:'Amostragem',min:0,max:100,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'escopo',label:'Amostragem vale para',onTxt:'só o conteúdo',offTxt:'o trace inteiro'},
  {type:'toggle',key:'evalOnline',label:'Avaliação online (juiz)'},
  {type:'range',key:'alertas',label:'Regras de alerta',min:0,max:2,fmt:v=>ALR[v]},
  {type:'range',key:'limite',label:'Limite de passos do agente',min:0,max:12,fmt:v=>v?v+' chamadas':'sem limite'},
  {type:'range',key:'promptV',label:'Prompt em produção',min:1,max:3,fmt:v=>VER[v]},
  {type:'toggle',key:'bugLaco',label:'Ferramenta do resumo com defeito'},
  {type:'toggle',key:'toolLenta',label:'Ferramenta do chat lenta (5 s)'},
  {type:'range',key:'pii',label:'Pedidos com dado pessoal',min:0,max:50,step:10,fmt:v=>v+'%'}],
 presets:[
  {label:'Operação saudável',cfg:{}},
  {label:'Um span só, ferramenta lenta',cfg:{spans:false,toolLenta:true}},
  {label:'Custo somando cache',cfg:{subtraiCache:false}},
  {label:'Amostra 10% do trace inteiro',cfg:{amostra:10,escopo:false}},
  {label:'Conteúdo bruto, 30% com PII',cfg:{conteudo:2,pii:30}},
  {label:'Canário v2 sem versão',cfg:{promptV:3,versao:false}},
  {label:'Agente em laço, sem limite',cfg:{bugLaco:true,limite:0,alertas:1}}],
 counters:[
  {key:'tr',label:'Traces'},
  {key:'custoC',label:'Custo do painel × real',get:P=>txtErr(estimativa(ult(P,JAN))),dep:['tr']},
  {key:'pii',label:'Dado pessoal gravado',tone:'fail'},
  {key:'notaC',label:'Nota online',get:P=>{const c=P.cfg;if(!c.evalOnline)return 'sem juiz';const t=notas(P,40);if(!t)return c.conteudo?'—':'sem conteúdo';
   if(t.n1||t.n2)return (t.n1?'v1 '+n1(t.v1,2):'')+(t.n1&&t.n2?' · ':'')+(t.n2?'v2 '+n1(t.v2,2):'');return 'todas '+n1(t.todas,2)},dep:['tr']},
  {key:'alerta',label:'Traces com alerta',tone:'mid'},
  {key:'piorC',label:'Pior trace (passos · u.c.)',get:P=>{const r=pior(ult(P,JAN));return r?r.passos+' · '+n1(r.real):'—'},dep:['tr'],tone:'fail'}],
 windows:[{key:'tr',label:'Últimos traces',size:12}],
 legend:[['ok','trace completo, sem alerta'],['mid','truncado, limite de passos, alerta ou só metadados'],['fail','dado pessoal gravado ou erro'],['mute','descartado pela amostragem']],
 configNome:'observabilidade.yml (simulação)',
 init(){return {n:0,hist:[],ult:null,culpado:null,alertasPor:{}}},
 tick(P){P.every('req',1.8,()=>pedido(P))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult,h=ult(P,JAN);
  P.node('user',{st:'on',sub:u?u.feat+' · usr '+u.user:'—'});
  P.node('agente',{st:!u?'idle':u.fim==='erro'?'alert':u.fim==='limite'?'mid':'on',sub:u?(u.fim==='limite'?'parou: limite':u.fim==='erro'?'timeout':u.passos+' chamadas'):(c.limite?'limite '+c.limite:'sem limite')});
  P.node('llm',{st:!u?'idle':u.fim==='truncado'?'mid':'on',sub:u?'v'+u.ver+' '+u.spans.filter(x=>x.tipo==='llm').slice(-1)[0].stop:VER[c.promptV]});
  P.node('tool',{st:c.bugLaco?'alert':c.toolLenta?'mid':'on',sub:c.bugLaco?'resumo: erro':c.toolLenta?'chat: 5,0 s':'0,4 s'});
  P.node('busca',{st:'on',sub:'0,3 s'});
  P.node('redacao',{st:c.conteudo===2?'alert':c.conteudo===1?'on':'off',sub:CONT[c.conteudo]});
  P.node('coletor',{st:c.amostra===0?'off':'on',sub:c.amostra+'% '+(c.escopo?'conteúdo':'traces')});
  const e=estimativa(h);P.node('backend',{st:!e?'idle':errOk(e)?'on':'alert',sub:!e||e.err==null?txtErr(e):'custo '+txtErr(e)});
  const t=notas(P,40);P.node('eval',{st:!c.evalOnline||!c.conteudo?'off':s.culpado==='v2'?'alert':t?'on':'idle',sub:!c.evalOnline?'desligada':!c.conteudo?'sem conteúdo':s.culpado?'culpada: '+s.culpado:t?'nota '+n1(t.todas,2):'—'});
  const ua=h.slice(-6).flatMap(r=>r.alertas);P.node('alerta',{st:c.alertas===0?'off':ua.length?'alert':'on',sub:ua.length?(()=>{const k=[...new Set(ua)];return k[0]+(k.length>1?' +'+(k.length-1):'')})():ALRC[c.alertas]})},
 configText(c){const L=['# observabilidade.yml — simulação didática (nomes e números ilustrativos)','tracing:',
  '  spans: '+(c.spans?'por_etapa        # busca, cada chamada ao LLM, cada ferramenta':'um_por_requisicao  # só o span HTTP raiz'),
  '  atributos:',
  '    uso_tokens: '+c.tokens+(c.tokens?'      # gen_ai.usage.input_tokens / output_tokens / cache_read':''),
  '    modelo_e_versao_prompt: '+c.versao+(c.versao?'   # gen_ai.request.model + app.prompt.version':''),
  '    feature_e_usuario: '+c.dono+(c.dono?'   # app.feature + app.user (pseudônimo, não o e-mail)':''),
  '    stop_reason_e_ttft: true',
  '  conteudo: '+['nenhum   # só metadados','redigido # PII mascarada antes de exportar','bruto    # prompt e resposta como vieram'][c.conteudo],
  'collector:',
  '  amostragem: '+c.amostra+'%   aplica_a: '+(c.escopo?'conteudo   # metadados e métricas: 100%':'trace_inteiro   # o resto é descartado'),
  'custo_por_trace:   # u.c. por 1k tokens: entrada 1 · cache 0,1 · saída 5 (ilustrativo)',
  '  formula: '+(c.subtraiCache?'(input_tokens - cache_read) * entrada + cache_read * cache + output * saida':'input_tokens * entrada + cache_read * cache + output * saida   # conta o cache duas vezes'),
  'avaliacao_online: '+(c.evalOnline?'juiz em traces amostrados'+(c.conteudo?' com conteúdo':'  # sem conteúdo: nada para avaliar'):'desligada'),
  'alertas: '+['[]','[taxa_de_erro]','[taxa_de_erro, laço (limite ou > 6 chamadas), custo_por_trace > '+ALERTA_CUSTO+' u.c., nota_online < 0,8]'][c.alertas],
  'agente:','  max_chamadas_llm: '+(c.limite||'nenhum   # só o timeout do gateway ('+TETO_SEM_LIMITE+' chamadas)'),
  'prompt_em_producao: '+['','suporte-v1','suporte-v2','canario {v1: 50%, v2: 50%}'][c.promptV],
  '# cenário: '+(c.bugLaco?'ler_documento devolve erro no resumo; ':'')+(c.toolLenta?'consultar_pedido leva 5 s; ':'')+c.pii+'% dos pedidos com dado pessoal (fictício)'];
  return L.join('\n')},
 leitura(P){const s=P.s,c=P.cfg,u=s.ult,t=[];if(!u)return 'Aguardando o primeiro trace…';
  t.push(`Trace #${u.n} (${u.feat}, prompt v${u.ver}): ${u.passos} chamada(s) ao LLM, ${n1(u.lat)} s, custo real ${n1(u.real)} u.c.${u.est!=null?`, painel diz ${n1(u.est)}`:', painel sem tokens'}.`);
  t.push(u.gargalo?`Gargalo pelos spans: <b>${{busca:'busca',llm:'LLM',tool:'ferramenta'}[u.gargalo]}</b>.`:'Um span só: dá para ver que demorou, não onde.');
  if(u.fim==='limite')t.push('O agente bateu no limite de passos e devolveu uma resposta de contingência.');
  if(u.fim==='erro')t.push(`Sem limite, o agente repetiu a ferramenta até o timeout (${TETO_SEM_LIMITE} chamadas).`);
  if(u.fim==='truncado')t.push('stop_reason <code>max_tokens</code>: a resposta foi cortada.');
  if(u.leak)t.push('<b>Dado pessoal gravado</b> no backend de traces.');
  const e=estimativa(ult(P,JAN));if(e&&e.err!=null&&!errOk(e))t.push(`O painel erra o custo em <b>${txtErr(e)}</b> nos últimos ${JAN} traces.`);
  if(s.culpado==='v2')t.push('A avaliação online separa por versão: a <b>v2</b> está pior.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_SPAN=`// Esqueleto com a API do OpenTelemetry para Java.
// ClienteLlm, Pedido e Resposta são SEUS tipos (pseudocódigo).
Resposta chamarLlm(Tracer tracer, ClienteLlm cliente, Pedido req) {
    Span span = tracer.spanBuilder("chat " + req.modelo())
        .setAttribute("gen_ai.operation.name", "chat")
        .setAttribute("gen_ai.request.model", req.modelo())
        .setAttribute("app.prompt.version", req.versaoPrompt()) // atributo seu
        .setAttribute("app.feature", req.feature())             // atributo seu
        .startSpan();
    try (Scope ignorado = span.makeCurrent()) {
        Resposta r = cliente.chamar(req);
        span.setAttribute("gen_ai.usage.input_tokens", r.tokensEntrada());
        span.setAttribute("gen_ai.usage.output_tokens", r.tokensSaida());
        span.setAttribute(AttributeKey.stringArrayKey("gen_ai.response.finish_reasons"),
            List.of(r.stopReason()));
        span.setAttribute("app.llm.ttft_ms", r.msAtePrimeiroToken()); // atributo seu
        return r;
    } catch (RuntimeException e) {
        span.recordException(e);
        span.setStatus(StatusCode.ERROR);
        throw e;
    } finally {
        span.end();
    }
}`;
const CODE_TRACE=`POST /suporte/perguntar                    9,4 s   (span HTTP raiz)
└─ invoke_agent suporte                    9,1 s   app.feature=chat
   ├─ busca_trechos                        0,3 s   app.rag.k=5
   ├─ chat modelo-medio                    1,3 s   tokens 4000/80  stop=tool_use
   ├─ execute_tool consultar_pedido        5,0 s   status=OK
   └─ chat modelo-medio                    3,0 s   tokens 4600/250 stop=end_turn
# nomes de span inspirados nas convenções GenAI; números ilustrativos`;
const CODE_REDIGIR=`import java.util.regex.Pattern;

public class Redigir {
    static final Pattern EMAIL = Pattern.compile("[\\\\w.+-]+@[\\\\w-]+(\\\\.[\\\\w-]+)+");
    static final Pattern CPF = Pattern.compile("\\\\b\\\\d{3}\\\\.?\\\\d{3}\\\\.?\\\\d{3}-?\\\\d{2}\\\\b");

    static String redigir(String texto) {
        String s = EMAIL.matcher(texto).replaceAll("[email]");
        return CPF.matcher(s).replaceAll("[cpf]");
    }

    public static void main(String[] args) {
        System.out.println(redigir("Sou a Ana, e-mail ana.teste@exemplo.com, CPF 123.456.789-09."));
    }
}
// $ java Redigir.java
// Sou a Ana, e-mail [email], CPF [cpf].      <- o nome passou: regex não basta`;
const CODE_CUSTO=`# custo de um span de chamada ao LLM (preços ilustrativos em u.c. por 1k tokens)
# ATENÇÃO à semântica do campo da SUA fonte:
#  - resposta da API da Anthropic: usage.input_tokens EXCLUI o que veio do cache
#  - spans OTel do SDK/API da Anthropic: gen_ai.usage.input_tokens INCLUI cache
sem_cache = input_tokens - cache_read_tokens - cache_write_tokens   # fonte "inclui"
custo = sem_cache * 1.0/1000 + cache_read_tokens * 0.1/1000
      + cache_write_tokens * PRECO_GRAVACAO/1000 + output_tokens * 5.0/1000`;
const CODE_ALERTAS=`# regras (pseudocódigo de alerta, janela de 10 min)
taxa_erro(rota)            > 2%              -> página
p95(app.llm.ttft_ms)       > 2000            -> ticket
max(chamadas_llm/trace)    > 6  ou  evento "limite_de_passos"   -> página
custo_por_trace(p99)       > 20 u.c.         -> ticket
nota_online(versão) - nota_online(versão anterior) < -0,15     -> segura o canário`;

const CON=[
 ['Trace, span e atributo','Trace é a árvore de uma requisição; span é uma etapa com início, fim, status e atributos.','Numa aplicação com LLM, as etapas que importam são: o span HTTP raiz, o loop do agente, a busca (retrieval), cada chamada ao modelo e cada ferramenta. Atributos são pares chave/valor no span: modelo, tokens, versão do prompt, motivo de parada.','Nota fiscal detalhada × total da compra.','“chat modelo-medio: 4.000 tokens de entrada, 250 de saída, stop end_turn, 3,0 s”.'],
 ['Convenções semânticas GenAI','Nomes padronizados do OpenTelemetry para atributos e spans de IA generativa (prefixo <code>gen_ai.</code>).','Exemplos: <code>gen_ai.operation.name</code>, <code>gen_ai.request.model</code>, <code>gen_ai.usage.input_tokens</code>, <code>gen_ai.usage.output_tokens</code>, <code>gen_ai.response.finish_reasons</code>. As convenções ainda evoluem e já trocaram nomes entre versões: fixe a versão da instrumentação e confira o status na página oficial antes de construir painéis em cima delas.','Tomada padrão: qualquer aparelho encaixa, mas a norma ainda está sendo revisada.','Painel que soma <code>gen_ai.usage.output_tokens</code> por <code>gen_ai.request.model</code>.'],
 ['Tokens, cache e a semântica do campo','O custo vem dos tokens de entrada, de saída e do que foi lido ou gravado no cache de prompt.','A mesma palavra “input_tokens” pode incluir ou excluir o cache conforme a fonte. Na API da Anthropic, a resposta separa (<code>input_tokens</code> sem cache + <code>cache_read_input_tokens</code> + <code>cache_creation_input_tokens</code>); nos spans OTel que o SDK/API da Anthropic emite, <code>gen_ai.usage.input_tokens</code> já inclui leituras e gravações. Somar de novo conta o cache duas vezes.','Extrato com subtotal e total: some só um dos dois.','Painel com custo 2× maior que a fatura.'],
 ['Stop reason (finish reason)','Por que o modelo parou de gerar.','Valores da API da Anthropic: <code>end_turn</code>, <code>max_tokens</code>, <code>tool_use</code>, <code>stop_sequence</code>, <code>pause_turn</code>, <code>refusal</code>. Taxa de <code>max_tokens</code> subindo = respostas cortadas; <code>refusal</code> subindo = recusas. Nenhum dos dois é erro HTTP: só aparece se você registrar.','O motivo da saída na ficha do pronto-socorro.','Após o deploy da v2, 20% dos traces com <code>max_tokens</code>.'],
 ['TTFT × latência total','Tempo até o primeiro token × tempo até o último.','TTFT reflete fila, prefill e tamanho da entrada; o resto é decode (tamanho da saída). Com streaming, o usuário sente o TTFT; sem streaming, sente o total. Medir os dois diz se o problema é entrada (prompt grande, cache frio) ou saída (resposta longa).','Tempo até o garçom aparecer × tempo até a conta.','v2: total subiu de 3 para 6,5 s, TTFT igual: a saída ficou maior.'],
 ['Custo por requisição, usuário e feature','Custo calculado por span e agregado pelos atributos de dono.','Sem <code>app.feature</code> e um identificador de usuário (pseudônimo), o painel só mostra o total. Com eles, você acha a feature que dobrou a conta ou o usuário que usa 30% do orçamento. Agregue a partir de 100% dos metadados (ou de métricas emitidas antes da amostragem).','Conta de luz por cômodo, não só o total do prédio.','Resumo: 18% das requisições, 64% do custo.'],
 ['Captura de conteúdo e PII','Guardar o texto de prompts e respostas no trace.','É o que permite depurar e avaliar, e é onde vazam dados pessoais. Opções: só metadados (padrão seguro), conteúdo redigido (mascarar antes de exportar), bruto (só com base legal, acesso restrito e retenção curta). Redação por regex pega formatos (e-mail, CPF), não nomes nem contexto. Na instrumentação da Anthropic, o modo padrão exporta só metadados.','Prontuário: o médico vê, a recepção vê só o horário.','<code>Sou a Ana, e-mail [email], CPF [cpf].</code>'],
 ['Amostragem de conteúdo × de metadados','Decidir o que guardar sem perder as contas.','Metadados (tokens, duração, status) são pequenos: guarde 100% ou gere métricas antes de amostrar. Conteúdo é grande e sensível: amostre. Amostrar o trace inteiro faz o painel de custo subestimar na proporção da amostra (e perder alertas). A estratégia geral de head/tail sampling está no lab Observabilidade.','Contar todos os votos, mas guardar cópia só de alguns.','Amostra de 10% do trace inteiro: custo do painel −90%.'],
 ['Avaliação online','Avaliar respostas reais a partir dos traces, continuamente.','Um juiz (LLM ou regras) pontua uma amostra de traces com conteúdo; sinais implícitos (refazer a pergunta, joinha, abandono) ajudam. Só vale se o resultado puder ser cortado por versão do prompt, modelo e feature. Juiz tem viés e custo: calibre contra rótulos humanos (lab Evals).','Pesquisa de satisfação na saída da loja, por vendedor.','Canário: v1 0,90 × v2 0,62.'],
 ['Laço de agente','O agente repete chamada e ferramenta sem progredir.','Causa comum: ferramenta devolve erro e o modelo tenta de novo. Sem limite de passos, só o timeout para, depois de gastar. Defesa: limite de passos no harness (contenção) + alerta em “bateu o limite” ou “chamadas por trace” (detecção). Um sem o outro esconde o defeito ou não segura o gasto.','Disjuntor e alarme de incêndio: um corta, o outro avisa.','25 chamadas por trace no resumo, custo 6× o normal.']];

window.TEMA={
id:'ia-observabilidade-llm',titulo:'Observabilidade de LLM: traces, custo, PII e avaliação online',curto:'Observabilidade de LLM',alvo:4,
premissa:'Nível assumido: dev que já colocou um assistente ou agente com LLM em produção e conhece os labs “Observabilidade” (traces, propagação, amostragem, SLO), “LLMOps” (custo e latência) e “Agentes” (loop e ferramentas). Aqui o recorte é o que muda quando a requisição tem chamadas de modelo e de ferramentas. Fatos da instrumentação da Anthropic conferidos na documentação em dez/2026; as convenções GenAI do OpenTelemetry ainda evoluem. Tokens, u.c. (unidades de custo), latências e notas do palco são ilustrativos. Cenário e dados fictícios.',
palco,
inicio:{titulo:'Um trace de LLM precisa responder: o que custou, quanto demorou, por que parou e se ficou bom',
 lead:'Num serviço comum, o trace mostra onde o tempo foi. Numa aplicação com LLM, a mesma requisição tem chamadas de modelo que custam por token, ferramentas que o modelo escolhe chamar, respostas que podem ser cortadas ou recusadas sem erro HTTP, e texto que pode conter dados pessoais. Observabilidade de LLM é decidir quais spans e atributos registrar, como calcular custo a partir deles, o que fazer com o conteúdo, como avaliar qualidade em produção e quando acordar alguém.',
 pontos:[['Por que existe','Respostas variam, custam por token e falham “com sucesso”: HTTP 200 com resposta truncada, recusa, laço de ferramenta ou qualidade pior depois de trocar o prompt. Sem spans e atributos certos, nada disso aparece.'],
  ['O que registrar','Um span por etapa (busca, chamada ao modelo, ferramenta) com modelo, versão do prompt, tokens de entrada, saída e cache, stop reason, TTFT e duração. Feature e usuário (pseudônimo) para atribuir custo.'],
  ['O que NÃO registrar sem pensar','Texto bruto de prompts e respostas: é dado pessoal em potencial. Metadados por padrão; conteúdo redigido e amostrado quando precisar depurar ou avaliar.'],
  ['Como saber se ficou bom','Avaliação online: juiz e sinais implícitos sobre uma amostra de traces, cortados por versão. Alertas de custo, laço e nota, além de erro e latência.'],
  ['O palco','O agente atende pedidos fictícios (chat e resumo): busca trechos, chama o LLM, usa ferramentas. Cada trace passa pela redação e pelo collector (amostragem) até o backend, que alimenta a avaliação online e os alertas.']]},
labIntro:'Mexa nos controles. O observabilidade.yml muda junto. Abaixo, o último trace como árvore de spans, com atributos, e o custo por feature e por usuário que o painel consegue mostrar contra o custo real.',

context:[
 {titulo:'Um log por pedido',cfg:{spans:false,tokens:false,versao:false,dono:false,evalOnline:false,alertas:1,toolLenta:true},
  texto:'Um assistente fictício de suporte loga uma linha por pedido: rota, status 200, 9 s. Usuários reclamam da demora. Onde está o tempo: na busca, no modelo ou na ferramenta? O log não diz, e o painel de custo está vazio.',olhe:'o contador de custo dizendo “sem tokens” e a leitura do Lab sem gargalo.',foco:['agente','backend']},
 {titulo:'Um span por etapa',cfg:{toolLenta:true},
  texto:'Com spans para busca, cada chamada ao LLM e cada ferramenta, com tokens e stop reason, o trace mostra: 5 s numa ferramenta, não no modelo. E o custo por trace aparece.',olhe:'Ferramenta em violeta e a árvore do trace na seção do Lab.',foco:['tool','llm']},
 {titulo:'A conta não fecha',cfg:{subtraiCache:false},
  texto:'O painel soma <code>input_tokens</code> e <code>cache_read</code> ao preço de entrada, mas nesta fonte o input já inclui o cache. O custo do painel fica muito acima da fatura.',olhe:'“Custo do painel × real” muito acima de zero e o Backend em alerta.',foco:['backend']},
 {titulo:'Conteúdo bruto nos traces',cfg:{conteudo:2,pii:30},
  texto:'Para depurar, alguém liga a captura do texto. Pedidos com e-mail e CPF (fictícios) vão parar no backend de traces, com outra retenção e outros acessos.',olhe:'“Dado pessoal gravado” subindo e tokens vermelhos na redação.',foco:['redacao','backend']},
 {titulo:'Canário: o juiz percebe a v2',cfg:{promptV:3},
  texto:'Metade do tráfego vai para o prompt v2. Nada de erro, latência aceitável. O juiz online, com conteúdo redigido e versão no span, mostra a v2 bem abaixo da v1.',olhe:'Eval online apontando a v2 e a nota por versão.',foco:['eval','llm']},
 {titulo:'Laço contido e avisado',cfg:{bugLaco:true,limite:6},
  texto:'A ferramenta do resumo passa a devolver erro e o agente insiste. O limite de passos segura o gasto e o alerta de laço avisa que há um defeito, em vez de esconder.',olhe:'Agente em violeta, alerta “laço” e o pior trace com 6 passos.',foco:['agente','alerta']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../observabilidade/">Observabilidade</a> (traces, propagação W3C, head/tail sampling, cardinalidade, SLO), <a href="../llmops/">LLMOps</a> (custo, latência, roteamento), <a href="../agentes/">Agentes</a> (loop e ferramentas) e <a href="../evals/">Evals</a> (LLM-as-judge e calibração). Útil: <a href="../ia-prompt-caching/">Prompt caching</a> e <a href="../ia-tokenizacao-custo/">Tokenização e custo</a>.</p><p><b>Este lab não ensina</b> a montar um Collector, escolher fornecedor de backend, nem a teoria geral de amostragem e SLO. <b>Propriedade a preservar:</b> a partir dos traces, você consegue dizer quanto cada requisição, feature e usuário custou, onde foi o tempo, por que o modelo parou e se a versão nova piorou, <b>sem</b> gravar dado pessoal em claro.</p>'],
  ['O que muda em relação a um serviço comum','<ul><li><b>Custo por requisição varia</b> com tokens: precisa de atributo, não de tabela fixa.</li><li><b>Falha silenciosa</b>: resposta cortada (<code>max_tokens</code>), recusa, laço de ferramenta e queda de qualidade vêm com HTTP 200.</li><li><b>Fluxo decidido pelo modelo</b>: o número de chamadas e de ferramentas muda por requisição; o span por etapa é o único jeito de ver o caminho.</li><li><b>O payload é texto do usuário</b>: depurar pede conteúdo, privacidade pede o contrário.</li><li><b>Qualidade é uma métrica de produção</b>, não só de pré-deploy.</li></ul>'],
  ['Estado em dez/2026','<p>O OpenTelemetry tem convenções semânticas para IA generativa (<code>gen_ai.*</code>), que ainda <b>evoluem</b>: nomes já mudaram entre versões. Fixe a versão da instrumentação, documente quais atributos seus painéis usam e trate atributos próprios com prefixo seu (<code>app.</code>). Alguns provedores já emitem spans: os SDKs e a API da Anthropic exportam spans OpenTelemetry (em beta na documentação consultada), com modo só metadados por padrão e modo com conteúdo opcional.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto + Passos “Instrumentar uma requisição do agente”.</li><li>Lab: presets de spans, custo e cache.</li><li>Passos “Do trace ao alerta” + presets de PII e canário.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Logs estruturados + métricas agregadas (sem tracing de LLM)','Uma chamada ao modelo por requisição, sem ferramentas; volume baixo; você só precisa de custo total e taxa de erro.','Agentes, RAG com várias etapas, ou quando precisa saber onde foi o tempo e quanto custou cada feature.','Barato e simples; não mostra o caminho nem atribui custo por etapa.'],
   ['Tracing OpenTelemetry com atributos GenAI no backend que você já tem','Já existe tracing no resto do sistema e você quer o LLM no mesmo trace (correlação com HTTP, banco, filas).','O backend não aguenta spans grandes com conteúdo, ou o time não tem quem mantenha a instrumentação.','Uma ferramenta e um trace ponta a ponta; você mantém nomes de atributo, painéis de custo e avaliação por conta própria, e as convenções ainda mudam.'],
   ['Plataforma dedicada de observabilidade de LLM (self-hosted ou SaaS)','Precisa de visualização de conversa, anotação, datasets a partir de traces e avaliação online prontos.','Dados não podem sair do seu ambiente e não há versão self-hosted aceitável; ou já existe stack que resolve.','Recursos de LLM prontos; mais um sistema, outro lugar para o dado pessoal e risco de trace partido se não aceitar contexto OTel.'],
   ['Spans emitidos pelo provedor (SDK/API)','Você usa o SDK do provedor e quer tokens e etapas internas (ferramentas do servidor) sem instrumentar à mão.','Vários provedores e você quer uma visão uniforme; ou as etapas do seu agente (busca, ferramentas locais) não aparecem ali.','Zero código para o básico; nomes e semântica são do provedor (ex.: o que <code>input_tokens</code> inclui) e o recurso pode estar em beta.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Conta que não fecha','<p><b>Como acontece:</b> o painel soma campos com semânticas diferentes (input que já inclui cache + cache de novo), usa preço de tabela antigo, soma spans do SDK e da API do mesmo pedido, ou soma só traces amostrados. <b>Detecção:</b> reconciliar o total do painel com a fatura do provedor todo mês, por modelo. <b>Recuperação:</b> uma fonte por requisição, fórmula documentada com a semântica do campo, metadados 100%.</p>'],
   ['Vazamento de dado pessoal pelos traces','<p>Conteúdo bruto exportado para um backend com retenção longa e acesso amplo. Também vaza por atributos (e-mail como id de usuário) e por mensagens de exceção. <b>Mitigação:</b> só metadados por padrão; redação antes de exportar (no processo ou no Collector); pseudônimo no lugar do id; retenção curta e acesso restrito para traces com conteúdo; teste que injeta dados fictícios e confere o backend.</p>'],
   ['Laço escondido','<p>Ferramenta falhando faz o agente repetir. Com limite de passos e sem alerta, o usuário recebe uma resposta genérica e ninguém vê; sem limite, o timeout corta depois de gastar. Contenção (limite) e detecção (alerta em “limite atingido” ou chamadas por trace) andam juntas.</p>'],
   ['Custo da própria observabilidade','<p>Spans com conteúdo são grandes (prompts de milhares de tokens) e o backend cobra por volume; juiz online é outra chamada de LLM por trace avaliado; atributos de alta cardinalidade (texto livre, id bruto) explodem métricas. Amostre conteúdo e avaliação, nunca os metadados que fecham a conta.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual decisão preserva custo correto, privacidade e capacidade de investigar? Pense antes de abrir.',itens:[
   ['Classificador interno de tickets, uma chamada por pedido, sem dado pessoal, 2 mil chamadas por dia.','Logs estruturados com tokens + métricas','Sem etapas para desenhar; o que importa é custo total, erro e stop reason.'],
   ['Agente de suporte com busca e 4 ferramentas, já com tracing OTel no resto da empresa.','Tracing OTel com atributos GenAI no backend atual','O valor está em ver o LLM dentro do mesmo trace da requisição HTTP e do banco.'],
   ['Time quer pegar 50 conversas ruins por semana, anotar e transformar em dataset de eval.','Conteúdo redigido e amostrado + plataforma ou ferramenta de anotação','Precisa do texto, mas não de todo o tráfego, e nunca em claro.'],
   ['Painel de custo por feature que vai para a diretoria.','Metadados 100% (ou métricas antes da amostragem), fórmula reconciliada com a fatura','Qualquer amostragem do trace inteiro subestima o custo na proporção da amostra.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Atributos que importam (e de onde vêm)',head:['Atributo','Por quê','Nome sugerido'],rows:[
  ['Modelo pedido e modelo que respondeu','Custo e comportamento mudam por modelo; fallback pode trocar o modelo','<code>gen_ai.request.model</code>, <code>gen_ai.response.model</code>'],
  ['Tokens de entrada e saída','Custo e limite de contexto','<code>gen_ai.usage.input_tokens</code>, <code>gen_ai.usage.output_tokens</code>'],
  ['Tokens lidos/gravados no cache','Custo real e saúde do cache de prompt','na Anthropic: <code>gen_ai.usage.cache_read.input_tokens</code> e <code>…cache_write…</code> (confira a fonte)'],
  ['Stop reason','Truncamento, recusa, uso de ferramenta','<code>gen_ai.response.finish_reasons</code>'],
  ['TTFT','Fila e prefill × decode','atributo seu (ex.: <code>app.llm.ttft_ms</code>) ou métrica do provedor'],
  ['Versão do prompt','Comparar antes/depois e canário','atributo seu (ex.: <code>app.prompt.version</code>)'],
  ['Feature e usuário','Atribuir custo; nunca e-mail ou CPF','atributos seus, com pseudônimo'],
  ['Passo do agente e nome da ferramenta','Laços, ferramenta lenta, ferramenta com erro','span por ferramenta (operação <code>execute_tool</code> nas convenções)']],nota:'Nomes gen_ai.* conforme as convenções semânticas GenAI do OpenTelemetry e a documentação da Anthropic consultadas em dez/2026; as convenções ainda evoluem. Atributos app.* são exemplos de atributos próprios.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Observabilidade de LLM × eval offline','Eval offline mede um dataset antes do deploy (lab Evals). Avaliação online mede tráfego real depois, a partir dos traces. Uma alimenta a outra.'],
  ['Trace com conteúdo × trace com metadados','Metadados fecham custo, latência e alertas; conteúdo serve para depurar e avaliar. Amostre e redija o segundo, não o primeiro.'],
  ['“input_tokens” × “input_tokens”','O mesmo nome pode incluir ou excluir o cache conforme a fonte. Leia a documentação do campo antes da fórmula.'],
  ['Limite de passos × alerta de laço','Limite segura o gasto; alerta avisa que há defeito. Só limite esconde o problema.'],
  ['HTTP 200 × sucesso','Resposta truncada, recusa e resposta de contingência chegam com 200. O stop reason e o fim do agente dizem o resto.']]}],

passosCfg:{},
passos:[
 {titulo:'Instrumentar uma requisição do agente',intro:'Da requisição HTTP ao trace exportado, com o que cada span carrega.',passos:fl([
  ['Span raiz e span do agente','A requisição HTTP já tem trace (lab Observabilidade). O loop do agente vira um span filho com feature e usuário (pseudônimo). Tudo o que o agente fizer fica embaixo.',CODE_TRACE],
  ['Busca (retrieval)','Span com duração, quantos trechos voltaram e o melhor score. Não grave os trechos em claro por padrão: podem ter dado de cliente.',null],
  ['Chamada ao modelo','Span por chamada: modelo, versão do prompt, tokens de entrada, saída e cache, stop reason, TTFT e duração. Status de erro e exceção quando falhar.',CODE_SPAN],
  ['Ferramenta','Span por execução, com nome e status. Erro aqui é o começo típico de um laço: o modelo lê o erro e tenta de novo.',null],
  ['Segunda chamada e fim do agente','A resposta final, com stop reason. Registre também como o agente terminou: resposta normal, limite de passos ou erro.',null],
  ['Exportar com redação','Antes de sair do processo (ou no Collector), mascare o que for dado pessoal. Redação por regex pega formatos, não nomes: trate como uma camada, não como garantia.',CODE_REDIGIR]],
  [{foco:['user','agente'],caminho:['user','agente']},{foco:['busca'],caminho:['agente','busca']},{foco:['llm'],caminho:['agente','llm']},{foco:['tool'],caminho:['agente','tool']},{foco:['llm','agente'],caminho:['agente','llm']},{foco:['redacao','coletor'],caminho:['agente','redacao','coletor'],tipo:'mid'}])},
 {titulo:'Do trace ao alerta',intro:'O que fazer com os spans depois que eles chegam.',passos:fl([
  ['Amostrar conteúdo, não metadados','Metadados de 100% dos traces (ou métricas emitidas antes de amostrar) fecham custo e alertas. Conteúdo é amostrado. Tail sampling (guardar erros e lentos) é do lab Observabilidade.',null],
  ['Calcular custo por span','Uma fonte por requisição (não some SDK e API do mesmo pedido), a semântica certa do campo de entrada e o preço da versão do modelo. Reconcilie com a fatura.',CODE_CUSTO],
  ['Atribuir por feature e usuário','Agregue o custo pelos atributos de dono. Pseudônimo estável, nunca e-mail: dá para somar sem saber quem é.',null],
  ['Avaliação online','Um juiz pontua uma amostra de traces com conteúdo redigido; o resultado volta para o trace e é cortado por versão do prompt. Juiz sem calibração vira opinião (lab Evals).',null],
  ['Alertas que importam para LLM','Além de erro e latência: TTFT, laço (limite atingido ou chamadas por trace), custo por trace e nota online por versão.',CODE_ALERTAS],
  ['Correlacionar com o resto','O mesmo trace id nos logs, o span HTTP raiz, o banco e a fila; deploys e versões de prompt como eventos. Assim “a nota caiu às 14h” encontra “o prompt v2 subiu às 13h58”.',null]],
  [{foco:['coletor'],caminho:['redacao','coletor','backend']},{foco:['backend'],caminho:['coletor','backend']},{foco:['backend','user']},{foco:['eval'],caminho:['backend','eval']},{foco:['alerta'],caminho:['backend','alerta'],tipo:'fail'},{foco:['agente','backend']}])}],

cenarios:[
 Q('Ferramenta do chat leva 5 s e o agente só tem um span por requisição. O que o painel consegue dizer?',['Que a ferramenta é o gargalo','Que a requisição demorou ~9 s, mas não onde','Que o LLM é o gargalo','Nada: sem span não há duração'],1,
  'O span raiz tem a duração total. Sem spans filhos, busca, chamadas ao modelo e ferramenta viram um bloco só.',
  {titulo:'Um span só',situacao:'Assistente com um span HTTP por requisição; uma ferramenta ficou lenta.',skill:'arvore',setup:{spans:false,toolLenta:true},rotulo:'um span só',
   ate:P=>(P.c.tr||0)>=3,tempo:16,resultado:P=>{const u=P.s.ult;return u?`Último trace: ${n1(u.lat)} s; gargalo: ${u.gargalo||'desconhecido'}.`:'—'},
   erros:['Culpar o modelo por padrão.','Achar que a média de latência por rota aponta a etapa.']}),
 Q('O painel soma <code>input_tokens</code> ao preço de entrada e <code>cache_read</code> ao preço de cache, numa fonte em que input já inclui o cache. O custo do painel fica…',['Certo','Abaixo do real','Bem acima do real','Igual, porque cache é barato'],2,
  'Os 3.000 tokens lidos do cache são cobrados duas vezes: a preço cheio (dentro de input) e a preço de cache. Num prompt com prefixo grande, o erro é de mais de 100%.',
  {titulo:'Cache contado duas vezes',situacao:'Fonte: spans em que gen_ai.usage.input_tokens inclui leituras de cache.',skill:'atributos',setup:{subtraiCache:false},rotulo:'soma o cache de novo',
   ate:P=>(P.c.tr||0)>=4,tempo:16,resultado:P=>`Custo do painel × real: ${txtErr(estimativa(ult(P,JAN)))}.`,
   erros:['Copiar a fórmula de uma fonte para outra sem ler a semântica do campo.','Validar o painel só pela tendência, nunca pela fatura.']}),
 Q('Prompt v2 no ar. A latência total da resposta final sobe de 3 s para 6,5 s. O TTFT…',['Também dobra','Fica igual: a diferença é a saída mais longa','Cai','Some do span'],1,
  'TTFT depende de fila, prefill e entrada; a v2 não mudou a entrada, mas responde com mais tokens (e às vezes bate <code>max_tokens</code>). O tempo extra é decode.',
  {titulo:'Mais lento por quê?',situacao:'Prompt v2 pede respostas mais completas.',skill:'atributos',setup:{promptV:2},rotulo:'prompt v2',
   ate:P=>(P.c.tr||0)>=5,tempo:16,resultado:P=>{const h=ult(P,10),t=h.filter(r=>r.fim==='truncado').length;const k=h.length?h[h.length-1].spans.filter(x=>x.tipo==='llm').slice(-1)[0]:null;return k?`Última chamada: TTFT ${n1(k.ttft)} s, ${k.out} tokens de saída, ${n1(k.dur)} s; ${t} de ${h.length} traces truncados (max_tokens).`:'—'},
   erros:['Escalar a infraestrutura do provedor quando o problema é o tamanho da saída.','Não registrar stop reason e não ver o truncamento.']}),
 Q('Amostragem de 10% aplicada ao trace inteiro. O custo por feature no painel fica…',['Certo, a amostra é representativa','Perto de 10% do real','Perto de 90% do real','Sem dados'],1,
  'O painel soma o que recebeu. Com 10% dos traces, soma ~10% do custo. Extrapolar multiplicando por 10 até funciona na média, mas some com o custo de um usuário específico e com alertas raros.',
  {titulo:'Amostra que some com a conta',situacao:'Collector descartando 90% dos traces para economizar.',skill:'custo',setup:{amostra:10,escopo:false},rotulo:'10% do trace inteiro',
   ate:P=>(P.c.tr||0)>=10,tempo:22,resultado:P=>`Custo do painel × real: ${txtErr(estimativa(ult(P,JAN)))}.`,
   erros:['Amostrar metadados junto com conteúdo.','Achar que o custo de um usuário raro aparece na amostra.']}),
 Q('Conteúdo bruto ligado, 30% dos pedidos com e-mail ou CPF (fictícios), amostra de 30%. O que chega ao backend?',['Nada de pessoal: o backend é interno','Dados pessoais em parte dos traces amostrados','Só os e-mails','Tudo é bloqueado pela amostragem'],1,
  'Todo trace amostrado com dado pessoal leva o texto como veio. “Interno” não é controle: o backend de traces tem outra retenção e outros acessos.',
  {titulo:'Texto bruto no trace',situacao:'Alguém ligou a captura para depurar e esqueceu.',skill:'pii',setup:{conteudo:2,pii:30},rotulo:'conteúdo bruto',
   ate:P=>(P.c.pii||0)>=2,tempo:22,resultado:P=>`${P.c.pii||0} trace(s) com dado pessoal gravado.`,
   erros:['Confiar que “é só log interno”.','Desligar todo o conteúdo e perder a avaliação online.']}),
 Q('Para não arriscar, o time deixa só metadados. O que acontece com a avaliação online?',['Continua igual','Para: o juiz não tem o que ler','Fica mais barata e igual','Passa a avaliar pelos tokens'],1,
  'Sem texto, não há resposta para julgar. A saída é conteúdo redigido e amostrado, não o extremo oposto.',
  {titulo:'Só metadados',situacao:'Captura de conteúdo desligada.',skill:'pii',setup:{conteudo:0},rotulo:'só metadados',
   ate:P=>(P.c.tr||0)>=5,tempo:16,resultado:P=>{const t=notas(P,10);return t?`Traces avaliados recentes: ${t.n}.`:'Nenhum trace avaliado.'},
   erros:['Achar que privacidade e avaliação são incompatíveis.']}),
 Q('Canário v1/v2, juiz ligado, mas sem o atributo de versão no span. O que o painel mostra?',['A v2 pior','Uma nota média que caiu, sem dizer de quem','A v1 pior','Nada'],1,
  'O juiz vê a queda, mas mistura as duas versões. Sem <code>app.prompt.version</code> no span, não dá para segurar o canário certo.',
  {titulo:'Canário sem versão',situacao:'Metade do tráfego no prompt v2.',skill:'evalonline',setup:{promptV:3,versao:false,amostra:50},rotulo:'canário sem versão',
   ate:P=>{const t=notas(P,40);return t&&t.n>=4},tempo:24,resultado:P=>{const t=notas(P,40);return t?`Nota média ${n1(t.todas,2)} em ${t.n} traces; culpada: ${P.s.culpado||'indefinida'}.`:'—'},
   erros:['Reverter tudo sem saber qual versão piorou.','Esperar que a taxa de erro mostre queda de qualidade.']}),
 Q('Ferramenta do resumo com defeito, sem limite de passos, alerta só de taxa de erro. O que acontece com cada resumo?',['Para na primeira falha','Repete até o timeout, gasta muito e só então o alerta de erro dispara','Fica em laço para sempre sem alerta','O limite padrão segura em 3'],1,
  'Sem limite no harness, só o timeout (aqui, 25 chamadas) para o agente. O alerta de erro chega depois que o gasto já aconteceu.',
  {titulo:'Agente em laço',situacao:'ler_documento devolve erro 500; o modelo tenta de novo.',skill:'alertas',setup:{bugLaco:true,limite:0,alertas:1},rotulo:'laço sem limite',
   ate:P=>ult(P,6).some(r=>r.fim==='erro'),tempo:20,resultado:P=>{const r=pior(ult(P,JAN));return r?`Pior trace: ${r.passos} chamadas, ${n1(r.real)} u.c. (um normal fica perto de 5).`:'—'},
   erros:['Confiar no timeout como limite de custo.','Pôr só o limite e não alertar: o defeito some.']})],

skills:[
 {id:'arvore',nome:'Árvore de spans: busca, chamada ao modelo e ferramenta',curto:'Spans',
  main:Q('Ferramenta do chat lenta (5 s), um span por requisição. Pela observabilidade, dá para dizer onde foi o tempo?',['Sim, pela duração total','Não: falta um span por etapa','Sim, pelo log de erro','Só com o conteúdo capturado'],1,'A duração total não decompõe as etapas.',
   {setup:{spans:false,toolLenta:true},rotulo:'um span só',ate:P=>(P.c.tr||0)>=3,tempo:14,resultado:P=>{const u=P.s.ult;return u?`${n1(u.lat)} s; gargalo: ${u.gargalo||'desconhecido'}.`:'—'}}),
  nar:Q('Num agente, o número de chamadas ao modelo por requisição é…',['Sempre 1','Variável: o modelo decide se chama ferramenta e quantas vezes','Fixo pelo prompt','Igual ao número de usuários'],1,'Por isso o trace precisa de um span por chamada e por ferramenta.'),
  devil:Q('“Basta um span por chamada ao modelo; ferramenta é código nosso, já tem log.” Procede?',['Procede','Não: o tempo e os erros da ferramenta ficam fora da árvore, e é ali que laços começam','Só para ferramentas externas'],1,'O trace precisa mostrar o caminho inteiro, inclusive o que o modelo decidiu chamar.'),
  explica:'Em aplicações com LLM, a requisição é um <b>caminho decidido pelo modelo</b>: busca, chamada, ferramenta, chamada de novo. Um span por etapa (com o span do agente como pai) mostra onde foi o tempo e quantas voltas o agente deu. Um span só mostra o total. Nas convenções GenAI, a chamada ao modelo e a execução de ferramenta têm operações próprias (<code>chat</code>, <code>execute_tool</code>).',
  reteste:Q('O trace mostra 3 chamadas ao modelo e 2 ferramentas numa requisição que costuma ter 2 e 1. Isso sugere…',['Nada','Uma volta a mais do agente: ferramenta falhou ou resposta incompleta','Problema de rede'],1,'Contar spans por tipo revela voltas extras.'),
  tarefa:{texto:'A ferramenta do chat está lenta e não dá para consertá-la agora. Faça os <b>4 últimos traces</b> apontarem o gargalo pela observabilidade.',setup:{spans:false,toolLenta:true},restricao:c=>c.toolLenta,
   check:P=>{const h=ult(P,4);return h.length>=4&&h.every(r=>r.gargalo!=null)},dica:'O que o painel precisaria ter para decompor 9 segundos em etapas?',ok:'Um span por etapa: o trace mostra busca, cada chamada e a ferramenta, e o tempo da ferramenta aparece sozinho.'}},
 {id:'atributos',nome:'Atributos que importam: tokens, cache, stop reason, TTFT',curto:'Atributos',
  main:Q('Spans sem atributos de uso e com a fórmula que soma o cache de novo. O painel de custo…',['Mostra o custo certo','Não mostra nada; e quando mostrar, vai superestimar','Subestima','Mostra só a saída'],1,'Sem tokens não há custo; com a fórmula errada, o cache é cobrado duas vezes.',
   {setup:{tokens:false,subtraiCache:false},rotulo:'sem tokens',ate:P=>(P.c.tr||0)>=3,tempo:14,resultado:P=>`Custo do painel: ${txtErr(estimativa(ult(P,JAN)))}.`}),
  nar:Q('Nos spans OTel da Anthropic, <code>gen_ai.usage.input_tokens</code> inclui as leituras do cache. Para o custo, os tokens SEM cache são…',['input_tokens','input_tokens − cache_read (− cache_write)','input_tokens + cache_read','output_tokens'],1,'Quando o campo inclui, subtraia antes de aplicar o preço cheio.'),
  devil:Q('“Na resposta da API o input_tokens já vem sem o cache, então a fórmula que subtrai está errada.” E aí?',['Está errada sempre','Depende da fonte: na resposta da API, input exclui o cache; nos spans, inclui. A fórmula segue a fonte','Tanto faz'],1,'Mesmo nome, semânticas diferentes: documente a fonte junto da fórmula.'),
  explica:'Os atributos que pagam a instrumentação: <b>modelo</b>, <b>versão do prompt</b>, <b>tokens</b> de entrada, saída e cache, <b>stop reason</b>, <b>TTFT</b> e duração. O custo sai deles, mas só com a semântica certa: na API da Anthropic, a resposta traz <code>input_tokens</code> sem o cache; nos spans OTel, <code>gen_ai.usage.input_tokens</code> inclui. Reconcilie com a fatura.',
  reteste:Q('Depois do deploy, 20% dos traces têm stop reason <code>max_tokens</code> e status OK. O que isso indica?',['Nada, é sucesso','Respostas cortadas: limite de saída baixo ou prompt pedindo respostas maiores','Erro do provedor'],1,'Stop reason é o único sinal de truncamento: o HTTP é 200.'),
  tarefa:{texto:'O painel de custo está sem dados e a fórmula soma o cache de novo. Faça o custo do painel bater com o real (erro <b>≤ 5%</b>) nos <b>12 últimos traces</b>.',setup:{tokens:false,subtraiCache:false},
   check:P=>{const h=ult(P,JAN);return h.length>=JAN&&errOk(estimativa(h))},dica:'São dois problemas: um de dado faltando e um de semântica do campo.',ok:'Tokens registrados por span e a fórmula com a semântica da fonte: o painel fecha com o custo real.'}},
 {id:'custo',nome:'Custo por requisição, usuário e feature',curto:'Custo',
  main:Q('Amostragem de 10% do trace inteiro, sem atributos de feature. O que o painel diz sobre o custo do resumo?',['O custo certo','Nada por feature, e o total sai perto de 10% do real','O dobro','Só o custo do chat'],1,'Sem atributo, não há corte; com amostra do trace inteiro, falta 90% dos dados.',
   {setup:{dono:false,escopo:false,amostra:10},rotulo:'sem dono, 10%',ate:P=>(P.c.tr||0)>=10,tempo:22,resultado:P=>`Custo do painel × real: ${txtErr(estimativa(ult(P,JAN)))}.`}),
  nar:Q('Para somar custo por usuário sem guardar o e-mail, o atributo deve ser…',['O e-mail','Um pseudônimo estável (ex.: hash com segredo)','Nenhum','O nome'],1,'Pseudônimo estável agrega sem expor quem é.'),
  devil:Q('“Multiplico a amostra de 10% por 10 e pronto.” Serve para o custo de um usuário específico?',['Serve','Não: na média funciona, mas um usuário com poucas requisições pode nem aparecer na amostra','Só para o resumo'],1,'Extrapolar serve para totais grandes; atribuição fina pede 100% dos metadados.'),
  explica:'Custo por requisição sai dos tokens do span; por <b>feature</b> e <b>usuário</b>, dos atributos de dono. Os metadados que fecham a conta devem ser <b>100%</b> (ou virar métricas antes da amostragem); amostre só o conteúdo. Usuário entra como pseudônimo, nunca como e-mail, e cuidado com cardinalidade em métricas (lab Observabilidade).',
  reteste:Q('A conta subiu 40% no mês. Qual corte responde mais rápido onde?',['Custo por rota HTTP','Custo por feature e por versão do prompt','Custo por servidor'],1,'O dono do gasto é a feature e a mudança é quase sempre uma versão.'),
  tarefa:{texto:'O conteúdo continua amostrado (no máximo <b>50%</b>, por custo de armazenamento). Faça o custo <b>por feature</b> (chat e resumo) bater com o real, erro <b>≤ 5%</b>, nos <b>12 últimos traces</b>.',setup:{dono:false,escopo:false,amostra:10},restricao:c=>c.amostra<=50,
   check:P=>{const h=ult(P,JAN);return h.length>=JAN&&['chat','resumo'].every(f=>errOk(estimativa(h,r=>r.feat===f)))},
   dica:'Duas perguntas: o painel sabe de qual feature é cada trace? E ele recebe os metadados de todos os traces?',ok:'Atributo de feature em todos os spans e amostragem só do conteúdo: o custo por feature fecha sem guardar texto de todo mundo.'}},
 {id:'pii',nome:'Conteúdo e PII: redigir, amostrar, reter pouco',curto:'PII',
  main:Q('Conteúdo bruto, 30% dos pedidos com dado pessoal fictício, amostra de 50%. O backend recebe…',['Nada pessoal','Dado pessoal em parte dos traces amostrados','Só metadados'],1,'Bruto é bruto.',
   {setup:{conteudo:2,pii:30,amostra:50},rotulo:'conteúdo bruto',ate:P=>(P.c.pii||0)>=2,tempo:16,resultado:P=>`${P.c.pii||0} trace(s) com dado pessoal.`}),
  nar:Q('Qual destes NÃO precisa de texto do usuário para funcionar?',['Avaliação online por juiz','Painel de custo por feature','Depurar uma resposta errada'],1,'Custo vem de metadados; juiz e depuração precisam de texto.'),
  devil:Q('“Redação por regex resolve, pode guardar tudo por um ano.” Procede?',['Procede','Não: regex pega formatos (e-mail, CPF), não nomes nem contexto; retenção curta e acesso restrito continuam necessários','Só se o backend for interno'],1,'Redação é uma camada, não garantia.'),
  explica:'Conteúdo é o que permite depurar e avaliar, e é onde mora o risco. Padrão: <b>só metadados</b>. Quando precisar de texto: <b>redigir antes de exportar</b> (no processo ou no Collector), <b>amostrar</b>, <b>reter pouco</b> e <b>restringir acesso</b>. Lembre de atributos (id de usuário) e mensagens de exceção. Na instrumentação da Anthropic, o modo padrão é só metadados.',
  reteste:Q('Onde aplicar a redação para que o dado pessoal não saia do seu ambiente?',['No painel','Antes de exportar: no processo ou num Collector seu','No backend do fornecedor'],1,'Depois de exportado, já saiu.'),
  tarefa:{texto:'Continue com <b>30%</b> dos pedidos com dado pessoal. Faça os <b>10 últimos traces</b> chegarem sem nenhum dado pessoal gravado <b>e</b> com pelo menos <b>2</b> avaliados pelo juiz online.',setup:{conteudo:2,pii:30,amostra:50},restricao:c=>c.pii>=30,
   check:P=>{const h=ult(P,10);return h.length>=10&&h.every(r=>!r.leak)&&h.filter(r=>r.judged).length>=2},
   dica:'Desligar todo o conteúdo protege, mas o juiz precisa ler algo. Existe meio-termo.',ok:'Conteúdo redigido e amostrado: o juiz lê, o backend não guarda dado pessoal em claro.'}},
 {id:'evalonline',nome:'Avaliação online a partir de traces',curto:'Eval online',
  main:Q('Canário v1/v2, sem juiz e sem versão no span. Como o time descobre que a v2 piorou?',['Pela taxa de erro','Não descobre pela observabilidade: precisa de nota online cortada por versão','Pela latência'],1,'Qualidade pior vem com HTTP 200.',
   {setup:{promptV:3,evalOnline:false,versao:false},rotulo:'canário às cegas',ate:P=>(P.c.tr||0)>=6,tempo:16,resultado:P=>`Culpada identificada: ${P.s.culpado||'nenhuma'}.`}),
  nar:Q('O juiz dá nota média 0,76 no canário. O que falta para decidir?',['Nada','Separar a nota por versão do prompt','Mais tokens'],1,'Média mistura as duas versões.'),
  devil:Q('“Se o juiz diz que a v2 é pior, revertemos sem olhar mais nada.” Procede?',['Procede','Não totalmente: juiz tem viés; confira uma amostra à mão e sinais implícitos antes de decidir','Nunca reverter'],1,'Calibre o juiz (lab Evals); a nota online é evidência, não sentença.'),
  explica:'Avaliação online usa os <b>traces de produção</b>: um juiz pontua uma amostra com conteúdo redigido, e a nota volta para o trace. Só é útil se puder ser <b>cortada por versão</b> do prompt, modelo e feature. Respostas que não terminaram (limite, erro) contam em outros alertas. Juiz custa uma chamada por trace avaliado e tem viés: amostre e calibre.',
  reteste:Q('Que sinais implícitos de qualidade dá para tirar sem juiz?',['Nenhum','Usuário refaz a pergunta, abandona, dá joinha ou pede humano','Só a latência'],1,'Sinais de comportamento complementam o juiz.'),
  tarefa:{texto:'O canário v1/v2 continua no ar. Faça a avaliação online apontar <b>qual versão piorou</b>.',setup:{promptV:3,evalOnline:false,versao:false},restricao:c=>c.promptV===3,
   check:P=>P.s.culpado==='v2',dica:'O juiz precisa existir e o painel precisa saber de que versão é cada trace avaliado.',ok:'Juiz sobre traces amostrados e versão no span: a nota da v2 aparece separada e o canário pode ser segurado.'}},
 {id:'alertas',nome:'Alertas: custo, erro, latência e laços de agente',curto:'Alertas',
  main:Q('Ferramenta com defeito, sem limite de passos, alerta só de erro. Quando alguém fica sabendo?',['Na primeira falha da ferramenta','Só quando o timeout corta, depois de ~25 chamadas por resumo','Nunca'],1,'O erro aparece só no fim do laço.',
   {setup:{bugLaco:true,limite:0,alertas:1},rotulo:'laço sem limite',ate:P=>ult(P,6).some(r=>r.fim==='erro'),tempo:18,resultado:P=>{const r=pior(ult(P,JAN));return r?`Pior trace: ${r.passos} chamadas, ${n1(r.real)} u.c.`:'—'}}),
  nar:Q('O limite de passos foi posto em 6. Sem regra de alerta nova, o que o usuário e o time veem?',['Usuário recebe contingência; time não vê nada','Os dois veem erro','O time recebe página'],0,'Contenção sem detecção esconde o defeito.'),
  devil:Q('“Com limite de passos, alerta de laço é redundante.” Procede?',['Procede','Não: o limite segura o gasto; o alerta avisa que a ferramenta quebrou e que usuários estão recebendo contingência','Só se o limite for alto'],1,'Os dois são necessários.'),
  explica:'Alertas de LLM vão além de erro e latência: <b>TTFT</b>, <b>laço</b> (evento “limite de passos” ou chamadas por trace acima do normal), <b>custo por trace</b> e <b>nota online por versão</b>. O limite de passos no harness é contenção; o alerta é detecção. Para contar chamadas por trace, você precisa de span por chamada (ou de um contador emitido pelo agente).',
  reteste:Q('Qual alerta pega um prompt novo que dobrou o tamanho das respostas sem erro nenhum?',['Taxa de erro','Custo por trace ou tokens de saída por versão','CPU'],1,'Custo e tokens por versão mostram a mudança.'),
  tarefa:{texto:'A ferramenta do resumo continua com defeito. Faça os <b>6 últimos traces</b> custarem no máximo <b>40 u.c.</b> cada, sem erro, <b>e</b> que pelo menos um deles dispare o alerta de laço.',setup:{bugLaco:true,limite:0,alertas:1},restricao:c=>c.bugLaco,
   check:P=>{const h=ult(P,6);return h.length>=6&&h.every(r=>r.real<=CAP&&r.fim!=='erro')&&h.some(r=>r.alertas.includes('laço'))},
   dica:'Uma mudança segura o gasto; outra faz alguém ficar sabendo. Cuidado: limite alto demais ainda custa caro.',ok:'Limite de passos contém o gasto e o alerta de laço transforma a contingência silenciosa em sinal.'}}],

diagnostico:[
 Q('Num agente, por que um span por requisição não basta?',['Basta','Porque o caminho (busca, chamadas, ferramentas) muda por requisição e o tempo precisa ser decomposto','Porque spans são baratos','Não sei'],1,'',{skill:'arvore'}),
 Q('Nos spans OTel da Anthropic, <code>gen_ai.usage.input_tokens</code>…',['Exclui o cache','Inclui leituras e gravações do cache','É só a saída','Não sei'],1,'',{skill:'atributos'}),
 Q('Para um painel de custo por feature, o que deve ser 100% (sem amostragem)?',['O conteúdo','Os metadados com tokens e feature','Nada','Não sei'],1,'',{skill:'custo'}),
 Q('Qual o padrão mais seguro para conteúdo de prompts nos traces?',['Bruto, com acesso restrito','Só metadados; conteúdo redigido e amostrado quando precisar','Bruto, porque é interno','Não sei'],1,'',{skill:'pii'}),
 Q('Ferramenta falhando e agente repetindo. Qual dupla resolve?',['Timeout maior','Limite de passos + alerta de laço','Só retry','Não sei'],1,'',{skill:'alertas'})],

final:{pergunta:Q('Palco: canário v1/v2, ferramenta do resumo com defeito, conteúdo bruto, 30% com dado pessoal, amostra de 10% do trace inteiro, fórmula que soma o cache, sem limite de passos e alerta só de erro. Qual conjunto de mudanças preserva custo correto, privacidade, qualidade e gasto?',
  ['Só ligar o limite de passos','Conteúdo redigido, amostragem só do conteúdo (com amostra suficiente para o juiz), fórmula com a semântica da fonte, limite de passos e regras de alerta de laço','Desligar conteúdo e juiz','Amostrar 100% de tudo, bruto'],1,
  'Cada problema quebra uma propriedade diferente: PII (bruto), custo (cache somado e amostra do trace inteiro), qualidade (juiz sem amostra suficiente para comparar versões) e gasto (laço sem limite e sem alerta).',
  {setup:{promptV:3,bugLaco:true,pii:30,conteudo:2,amostra:10,escopo:false,subtraiCache:false,limite:0,alertas:1},rotulo:'tudo errado ao mesmo tempo',tempo:6}),
 tarefa:{texto:'Sem tirar o canário, o defeito da ferramenta nem os <b>30%</b> de pedidos com dado pessoal, e com conteúdo amostrado em no máximo <b>50%</b>: nos últimos traces, <b>nenhum dado pessoal</b> gravado (10), <b>custo do painel</b> com erro ≤ 5% (12), avaliação online apontando a <b>versão culpada</b>, e os <b>6 últimos</b> com no máximo 40 u.c., sem erro, com <b>alerta de laço</b> disparado.',
  setup:{promptV:3,bugLaco:true,pii:30,conteudo:2,amostra:10,escopo:false,subtraiCache:false,limite:0,alertas:1},
  restricao:c=>c.promptV===3&&c.bugLaco&&c.pii>=30&&c.amostra<=50,
  check:P=>{const h10=ult(P,10),h12=ult(P,JAN),h6=ult(P,6);return h12.length>=JAN&&h10.every(r=>!r.leak)&&errOk(estimativa(h12))&&P.s.culpado==='v2'&&h6.every(r=>r.real<=CAP&&r.fim!=='erro')&&h6.some(r=>r.alertas.includes('laço'))},
  dica:'Vá por propriedade: o que grava dado pessoal? O que faz o painel errar a conta (são duas coisas)? O juiz tem traces suficientes de cada versão? O que segura e o que avisa o laço?',
  ok:'Redação, metadados 100% com fórmula certa, juiz com amostra suficiente e versão no span, limite de passos e alerta de laço: custo, privacidade, qualidade e gasto preservados ao mesmo tempo.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · A fatura que dobrou em silêncio','<p><b>Contexto.</b> Um assistente fictício de uma loja de exemplo. A fatura do provedor dobrou num mês; nenhum alerta disparou. <b>Investigação.</b> Com custo por feature e versão, o resumo respondia por 70% do gasto desde que o prompt v2 pediu “respostas completas”: tokens de saída 2,4× maiores e 15% de <code>max_tokens</code>. <b>Correção.</b> Limite de saída por feature, alerta de tokens de saída por versão, revisão do prompt. <b>Aprendizado.</b> Custo é uma métrica de deploy, não só de fim de mês.</p>'],
  ['Case 2 · O painel que custava mais que a fatura','<p><b>Contexto.</b> Time migrou de logs da resposta da API para spans OTel e manteve a fórmula. <b>Problema.</b> O painel passou a mostrar o dobro da fatura. <b>Causa.</b> Na resposta, <code>input_tokens</code> excluía o cache; nos spans, incluía. <b>Correção.</b> Fórmula por fonte, teste que compara o painel com um dia de fatura. <b>Aprendizado.</b> Mesmo nome, semântica diferente.</p>'],
  ['Case 3 · CPF no backend de traces','<p><b>Contexto.</b> Para depurar um bug, alguém ligou o conteúdo bruto “por uma semana”. Três meses depois, uma auditoria interna achou dados pessoais (aqui, fictícios) num backend com retenção de um ano. <b>Correção.</b> Só metadados por padrão; conteúdo redigido no Collector, com amostra e retenção de 14 dias; teste diário que injeta um CPF fictício e falha se ele aparecer no backend. <b>Aprendizado.</b> Configuração temporária precisa de prazo e de teste.</p>'],
  ['Case 4 · O agente educado que gastava 6×','<p><b>Contexto.</b> Uma ferramenta de leitura de documentos passou a devolver erro depois de uma mudança de permissão. O agente tinha limite de 10 passos e respondia “não consegui ler o documento, tente mais tarde”. <b>Problema.</b> Nenhum erro, nenhum alerta; custo do resumo 6× maior. <b>Correção.</b> Alerta em “limite de passos atingido” por feature e em erro por ferramenta; limite menor para o resumo. <b>Aprendizado.</b> Contenção sem detecção esconde o defeito.</p>'],
  ['Case 5 · A nota que caiu às 14h','<p><b>Contexto.</b> A nota online caiu de 0,88 para 0,74 numa tarde. <b>Investigação.</b> Com versão do prompt e modelo nos spans, a queda estava toda num modelo de fallback que entrou por limite de taxa. <b>Correção.</b> Atributo do modelo que <b>respondeu</b> (não só o pedido) e alerta de nota por modelo. <b>Aprendizado.</b> Corte a nota pelo que mudou: versão, modelo, feature.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Um span por requisição em agente','Latência alta sem etapa culpada','Span por busca, chamada e ferramenta'],
   ['Somar o cache de novo','Painel acima da fatura','Fórmula conforme a semântica da fonte'],
   ['Somar spans do SDK e da API do mesmo pedido','Tokens em dobro','Uma fonte por requisição'],
   ['Amostrar o trace inteiro','Custo do painel abaixo da fatura; alertas raros somem','Metadados 100%, amostra só do conteúdo'],
   ['E-mail como id de usuário','Dado pessoal em todo span e alta cardinalidade','Pseudônimo estável'],
   ['Conteúdo bruto “temporário”','Dado pessoal em backend de retenção longa','Redação, amostra, retenção curta, teste'],
   ['Juiz sem versão no span','Nota cai sem culpado','Cortar a nota por versão, modelo e feature'],
   ['Limite de passos sem alerta','Contingência silenciosa e custo alto','Alerta em limite atingido e chamadas por trace']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[
   ['Só metadados','Privacidade e volume baixo','Sem depuração de conteúdo nem juiz'],
   ['Conteúdo redigido e amostrado','Depurar e avaliar com risco menor','Redação imperfeita; pipeline a manter'],
   ['Conteúdo bruto, acesso restrito','Depuração completa','Risco jurídico e de vazamento; exige base legal e retenção curta'],
   ['Juiz online','Qualidade de produção por versão','Uma chamada extra por trace avaliado; viés'],
   ['Plataforma dedicada','Recursos de LLM prontos','Mais um sistema e mais um lugar com dado sensível']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Que atributos você registraria numa chamada de LLM e por quê?',partes:[['Resposta.','Modelo pedido e que respondeu, versão do prompt, tokens de entrada, saída e cache, stop reason, TTFT, duração, status; feature e usuário pseudônimo. Cada um responde a uma pergunta: custo, truncamento, latência, regressão, dono.'],['Armadilha.','Listar “o prompt e a resposta” primeiro: é o atributo mais arriscado e o menos necessário para custo e alerta.','mid']]},
   {q:'Como você garante que o painel de custo bate com a fatura?',partes:[['Resposta.','Uma fonte por requisição, fórmula com a semântica documentada do campo (cache incluído ou não), preço por versão de modelo, metadados 100%, e reconciliação periódica com a fatura do provedor.']]},
   {q:'Como você detecta um agente em laço antes da fatura?',partes:[['Resposta.','Span por chamada e por ferramenta; alerta em chamadas por trace acima do normal e em “limite de passos atingido”; erro por ferramenta. O limite no harness segura o gasto, o alerta chama alguém.']]},
   {q:'Quando NÃO capturar conteúdo nos traces?',partes:[['Resposta.','Quando não há uso definido (depuração, avaliação), quando não há redação nem retenção curta, ou quando o dado é sensível e não há base legal. Metadados já respondem custo, latência e alertas.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: desenhe a árvore de spans de uma requisição do seu agente, com os atributos de cada span.','Falhas: liste como o seu painel de custo pode divergir da fatura e como provar que não diverge.','Arquiteto: proponha a política de conteúdo (o que capturar, onde redigir, amostra, retenção, acesso) para um assistente com dados pessoais.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Trace, span, atributo · tokens · stop reason · TTFT'],['Dependentes','Convenções GenAI · semântica do campo de tokens · custo por feature e usuário · amostragem de conteúdo × metadados · redação'],['Avançados','Avaliação online por versão · alertas de laço, custo e nota · correlação com deploys · spans do provedor'],['Labs relacionados','Observabilidade (antes) · LLMOps · Agentes · Evals (juiz) · Guardrails · Prompt caching · Streaming (TTFT)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Span','Uma etapa do trace, com início, fim, status e atributos.'],['gen_ai.*','Prefixo das convenções semânticas GenAI do OpenTelemetry.'],['TTFT','Tempo até o primeiro token da resposta.'],['Stop reason','Motivo de parada da geração.'],['Redação','Mascarar dado pessoal antes de exportar.'],['Pseudônimo','Identificador estável que não revela a pessoa.'],['Avaliação online','Pontuar respostas reais a partir dos traces.'],['u.c.','Unidade de custo ilustrativa deste lab.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://opentelemetry.io/docs/specs/semconv/gen-ai/">OpenTelemetry — Semantic conventions for generative AI</a> (consultado em dez/2026; status e nomes evoluem)','<a href="https://platform.claude.com/docs/en/build-with-claude/prompt-caching">Anthropic — Prompt caching</a> (campos de uso do cache na resposta)','Documentação da Anthropic sobre OpenTelemetry (SDK e API, em beta em dez/2026): modos de conteúdo e atributos de uso nos spans','<a href="https://opentelemetry.io/docs/languages/java/api/">OpenTelemetry — API para Java</a> (Tracer, Span, Scope)']}]
};

/* ---------- Lab livre: árvore do último trace e custo por feature/usuário ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const s=palco.s,u=s.ult;const key=u?u.n+'|'+JSON.stringify(palco.cfg):'0';if(key===prev)return;prev=key;
  if(!u){out.replaceChildren(H('p','muted','Aguardando o primeiro trace.'));return}
  const a=u.attr,L=[];
  L.push(`POST /suporte/${u.feat}   ${n1(u.lat)} s${a.dono?'   app.feature='+u.feat+' app.user=usr-'+u.user:''}`);
  if(!a.spans){L.push('  (um span só: as etapas não aparecem)');}
  else{L.push(`└─ invoke_agent suporte   ${u.passos} chamada(s)   fim=${u.fim}`);
   const vis=u.spans.length>9?u.spans.slice(0,6).concat([{tipo:'...'}],u.spans.slice(-2)):u.spans;
   vis.forEach(x=>{if(x.tipo==='...'){L.push(`   │  … mais ${u.spans.length-8} spans iguais`);return}
    if(x.tipo==='busca')L.push(`   ├─ busca_trechos            ${n1(x.dur)} s`);
    else if(x.tipo==='tool')L.push(`   ├─ execute_tool ${x.nome.padEnd(17)} ${n1(x.dur)} s   status=${x.ok?'OK':'ERROR'}`);
    else L.push(`   ├─ chat modelo-medio        ${n1(x.dur)} s   stop=${x.stop}`+(a.tokens?`  in=${x.inp} cache=${x.cache} out=${x.out}`:'')+(a.versao?`  prompt=v${x.ver}`:'')+`  ttft=${n1(x.ttft)}`)})}
  if(u.cont)L.push(`conteúdo exportado: ${u.cont}`+(u.pii?(u.leak?'  <- DADO PESSOAL EM CLARO':'  (e-mail/CPF mascarados)'):''));
  else L.push(u.meta?'conteúdo: não exportado (só metadados)':'trace descartado pela amostragem');
  if(u.judged)L.push(`avaliação online: nota ${n1(u.score,2)}`);
  if(u.alertas.length)L.push('alertas: '+u.alertas.join(', '));
  const h=s.hist.slice(-JAN);const linha=(rot,f)=>{const e=estimativa(h,f),real=h.filter(f).reduce((x,r)=>x+r.real,0);return [rot,n1(real),!e?'—':e.sem?'sem atributo':n1(e.est),txtErr(e)]};
  const rows=[linha('chat',r=>r.feat==='chat'),linha('resumo',r=>r.feat==='resumo')].concat('ABCD'.split('').map(x=>linha('usr-'+x,r=>r.user===x)));
  const HD=['Corte','Real (u.c.)','Painel','Erro'];const tb=el('table',{class:'stack-t'});tb.append(el('thead',null,el('tr',null,...HD.map(t=>el('th',null,t)))));
  const tbody=el('tbody');rows.forEach(r=>tbody.append(el('tr',null,...r.map((t,i)=>el('td',{'data-l':HD[i]},t)))));tb.append(tbody);
  out.replaceChildren(H('p',null,`Trace <b>#${u.n}</b> como o backend o vê (nomes inspirados nas convenções GenAI; números ilustrativos).`),codeBlock(L.join('\n')),
   H('p',null,`Custo dos últimos ${h.length} traces por feature e por usuário (pseudônimo):`),tb)};
 box.append(H('h3',null,'Último trace e custo atribuído'),H('p','muted','Simulação: o que o painel consegue mostrar depende dos atributos, da amostragem e da fórmula configurados.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
