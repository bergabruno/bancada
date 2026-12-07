/* Tema: LLMOps e modelos locais — conteúdo (o motor não muda). Migra "Lab de LLMOps" e "Lab de Modelos Locais e VRAM". */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const MODS=[{n:'modelo 3B',p:3.1,L:28,kv:2,d:128,err:.55},{n:'qwen3:8b',p:8.2,L:36,kv:8,d:128,err:.35},{n:'qwen3:14b',p:14.8,L:40,kv:8,d:128,err:.2}];
const BITS=[['Q4_K_M',4.85],['Q5_K_M',5.7],['Q8_0',8.5],['F16',16]];
const IN_FIX=4000,IN_VAR=2000,OUT=300,P_IN=3,P_OUT=15; // US$/1M tokens, hipotéticos
function vram(c){const m=MODS[c.modelo],ctx=2**c.ctx,w=m.p*BITS[c.bits][1]/8,kv=2*m.L*m.kv*m.d*2*ctx/1e9,ov=.5,tot=w+kv+ov;
 const fit=Math.max(0,Math.min(1,(8-kv-ov)/w)),cpu=1-fit,tps=1/(w*fit/288+w*cpu/60);return {w,kv,ov,tot,cpu,tps,ctx}}
const custoApi=c=>((c.promptCache?IN_FIX*.1:IN_FIX)+IN_VAR)*P_IN/1e6+OUT*P_OUT/1e6;
const p95=P=>{const a=(P.s.lat||[]).slice().sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(a.length*.95))]:0};
const acc=P=>{const n=P.c.resp||0;return n?Math.round((P.c.rOk||0)/n*100):0};
const c1k=P=>{const n=P.c.resp||0;return n?(P.s.custo/n*1000):0};
const SLO=15;

/* ---------- simulação do palco ---------- */
function pergunta(P){const c=P.cfg,s=P.s;const rep=P.rand()*100<c.repetidas,cx=P.rand()*100<c.complexas,rt=P.rand()<.2;
 P.send('user','gw','ok',()=>{
  if(c.cacheSem&&rep){const t=c.limiar/100;const hitP=Math.min(.95,(1.02-t)*6);const wrongP=c.ctxKey?Math.max(0,(.9-t))*1.5:Math.max(.05,(.97-t)*3)+(rt?.5:0);
   if(c.ctxKey&&rt){}else if(P.rand()<hitP){const errado=P.rand()<wrongP;P.count('hits');if(errado)P.count('hitErr');
    P.send('gw','cache',errado?'fail':'ok',()=>P.send('cache','gw',errado?'fail':'ok',()=>fecha(P,{lat:.3,ok:!errado,custo:0,via:'cache',spans:[['cache semântico',.3]]})));return}}
  const api=c.rotear?cx:!c.local;P.send('gw','router','ok',()=>api?viaApi(P):viaLocal(P,cx))})}
function viaApi(P){const c=P.cfg;const ok=P.rand()>.05,lat=c.promptCache?2.6:3.2;
 P.send('router','api','ok',()=>P.send('api','router',ok?'ok':'fail',()=>fecha(P,{lat,ok,custo:custoApi(c),via:'api',spans:[['roteador',.02],['API: prefill+decode',lat]]})))}
function viaLocal(P,cx){const c=P.cfg,s=P.s,v=vram(c),m=MODS[c.modelo];
 const frio=!c.keepAlive&&P.rand()<.5;const pre=1.2+v.cpu*20,dec=OUT/v.tps,lat=(frio?24.8:0)+pre+dec;
 const trunc=v.ctx<IN_FIX+IN_VAR+OUT;const ok=!trunc&&P.rand()>(cx?m.err:.05)*(c.bits>=2?.8:1);
 if(frio){P.count('frio');P.flash('gpu','mid')}if(v.cpu>0)P.send('gpu','cpu','fail');
 P.send('router','local','ok',()=>P.send('local','gpu',v.cpu>0?'mid':'ok',()=>P.send('gpu','local','ok',()=>P.send('local','router',ok?'ok':'fail',()=>
  fecha(P,{lat,ok,custo:0,via:'local',trunc,spans:[['roteador',.02]].concat(frio?[['cold start (carregar pesos)',24.8]]:[]).concat([['prefill '+(IN_FIX+IN_VAR)+' tok',pre],['decode '+OUT+' tok',dec]])})))))}
function fecha(P,r){const s=P.s,c=P.cfg;s.lat.push(r.lat);if(s.lat.length>40)s.lat.shift();s.custo+=r.custo;s.ult=r;
 const k=!r.ok?'fail':r.lat>SLO?'mid':'ok';P.path(['gw','user'],k,()=>{P.count('resp');if(r.ok)P.count('rOk');if(r.lat>SLO)P.count('lento');P.win('resp',k);P.log('resposta',{via:r.via,lat:+r.lat.toFixed(1),ok:r.ok,trunc:!!r.trunc})});
 if(c.tracing)P.send('cache','obs','ok')}

const palco={
 nodes:[
  {id:'user',label:'Usuários',x:.1,y:.16},{id:'gw',label:'Gateway',x:.36,y:.16},{id:'cache',label:'Cache sem.',x:.62,y:.16},{id:'obs',label:'Observab.',x:.88,y:.16},
  {id:'router',label:'Roteador',x:.36,y:.5},{id:'local',label:'Local',x:.62,y:.5},{id:'api',label:'API grande',x:.88,y:.5},
  {id:'cpu',label:'CPU/RAM',x:.36,y:.84},{id:'gpu',label:'GPU 8 GB',x:.62,y:.84}],
 edges:[{from:'user',to:'gw'},{from:'gw',to:'cache',show:c=>c.cacheSem},{from:'cache',to:'obs',dash:true,show:c=>c.tracing},{from:'gw',to:'router'},
  {from:'router',to:'local'},{from:'router',to:'api',bend:.25},{from:'local',to:'gpu'},{from:'gpu',to:'cpu',dash:true}],
 defaults:{perguntas:8,repetidas:30,complexas:30,modelo:1,bits:0,ctx:13,limiar:94,cacheSem:true,ctxKey:true,rotear:true,local:true,promptCache:true,keepAlive:true,tracing:true},
 controls:[
  {type:'range',key:'perguntas',label:'Perguntas por minuto',min:0,max:12},
  {type:'range',key:'repetidas',label:'Perguntas parecidas com anteriores',min:0,max:80,step:10,fmt:v=>v+'%'},
  {type:'range',key:'complexas',label:'Perguntas complexas',min:0,max:80,step:10,fmt:v=>v+'%'},
  {type:'range',key:'modelo',label:'Modelo local',min:0,max:2,fmt:v=>MODS[v].n},
  {type:'range',key:'bits',label:'Quantização',min:0,max:3,fmt:v=>BITS[v][0]},
  {type:'range',key:'ctx',label:'Contexto (num_ctx)',min:11,max:15,fmt:v=>(2**v).toLocaleString('pt-BR')+' tok'},
  {type:'range',key:'limiar',label:'Limiar do cache semântico',min:80,max:100,fmt:v=>(v/100).toFixed(2)},
  {type:'toggle',key:'cacheSem',label:'Cache semântico'},
  {type:'toggle',key:'ctxKey',label:'Chave do cache',onTxt:'com contexto',offTxt:'só similaridade'},
  {type:'toggle',key:'rotear',label:'Roteamento por complexidade'},
  {type:'toggle',key:'local',label:'Sem roteamento, tudo vai para',onTxt:'o modelo local',offTxt:'a API grande'},
  {type:'toggle',key:'promptCache',label:'Cache de prompt (API)'},
  {type:'toggle',key:'keepAlive',label:'Modelo local',onTxt:'mantido carregado',offTxt:'descarrega ocioso'},
  {type:'toggle',key:'tracing',label:'Tracing e métricas'}],
 presets:[
  {label:'Operação saudável',cfg:{}},
  {label:'Derrubar a VRAM (14B em Q8)',cfg:{modelo:2,bits:2,ctx:14,rotear:false,local:true}},
  {label:'Contexto 4k com RAG',cfg:{ctx:12,rotear:false,local:true}},
  {label:'Cold start constante',cfg:{keepAlive:false,rotear:false,local:true}},
  {label:'Cache semântico sem contexto',cfg:{limiar:86,ctxKey:false,repetidas:60}},
  {label:'Tudo na API, sem cache de prompt',cfg:{rotear:false,local:false,promptCache:false}},
  {label:'Voar às cegas',cfg:{tracing:false}}],
 counters:[
  {key:'p95C',label:'p95',get:P=>!P.cfg.tracing?'sem métrica':P.s.lat.length?p95(P).toFixed(1)+' s':'—',dep:['resp']},
  {key:'accC',label:'Acerto',get:P=>!P.cfg.tracing?'sem métrica':P.c.resp?acc(P)+'%':'—',dep:['resp']},
  {key:'custoC',label:'US$ / 1.000',get:P=>!P.cfg.tracing?'sem métrica':P.c.resp?c1k(P).toFixed(2):'—',dep:['resp']},
  {key:'hits',label:'Hits do cache',tone:'mid'},
  {key:'hitErr',label:'Hits errados',tone:'fail'},
  {key:'vramC',label:'VRAM · tok/s',get:P=>{const v=vram(P.cfg);return v.tot.toFixed(1)+' GB · '+Math.round(v.tps)},dep:['resp'],tone:'fail'}],
 windows:[{key:'resp',label:'Respostas',size:12}],
 legend:[['ok','certa e dentro do SLO (15 s)'],['mid','lenta: acima do SLO'],['fail','errada (hit errado, contexto estourado, modelo fraco)'],['mute','—']],
 configNome:'config/llm.yml + gateway (simulação)',
 init(){return {lat:[],custo:0,ult:null}},
 tick(P){const c=P.cfg;if(c.perguntas>0)P.every('q',12/c.perguntas,()=>pergunta(P))},
 paint(P){const c=P.cfg,v=vram(c);
  P.node('user',{st:'on',sub:c.perguntas+'/min'});
  P.node('gw',{st:'on',sub:c.rotear?'roteia':'sem roteamento'});
  P.node('cache',{st:c.cacheSem?((P.c.hitErr||0)?'alert':'on'):'off',sub:c.cacheSem?'limiar '+(c.limiar/100).toFixed(2):'desligado'});
  P.node('obs',{st:c.tracing?'on':'off',sub:c.tracing?'traces + métricas':'às cegas'});
  P.node('router',{st:'on',sub:c.rotear?c.complexas+'% → API':(c.local?'tudo local':'tudo API')});
  P.node('local',{st:v.ctx<IN_FIX+IN_VAR+OUT?'alert':v.cpu>0?'mid':'on',sub:MODS[c.modelo].n.replace('qwen3:','')+' '+BITS[c.bits][0]});
  P.node('api',{st:'on',sub:'US$ '+(custoApi(c)*1000).toFixed(1)+'/1k'});
  P.node('gpu',{st:v.tot>8?'alert':v.tot>7?'mid':'on',sub:v.tot.toFixed(1)+' GB'});
  P.node('cpu',{st:v.cpu>0?'alert':'off',sub:v.cpu>0?Math.round(v.cpu*100)+'% dos pesos':'ociosa'})},
 configText(c){const v=vram(c);return [
  '# config/llm.yml + gateway — simulação didática',
  'assistente.llm.local:',
  '  modelo: '+MODS[c.modelo].n+'   quantizacao: '+BITS[c.bits][0],
  '  num_ctx: '+v.ctx+'      # prompt RAG+tools ~'+(IN_FIX+IN_VAR)+' tok + '+OUT+' de saída',
  '  num_predict: '+OUT+'   think: false',
  '  keep_alive: '+(c.keepAlive?'"30m"':'"0"   # descarrega: cold start'),
  'assistente.llm.api:',
  '  prompt_cache: '+c.promptCache+'   # prefixo estável de '+IN_FIX+' tok',
  'roteamento:',
  '  por_complexidade: '+c.rotear+(c.rotear?'':'   # tudo → '+(c.local?'local':'api')),
  'cache_semantico:',
  '  ligado: '+c.cacheSem+'   limiar: '+(c.limiar/100).toFixed(2),
  '  chave: '+(c.ctxKey?'[embedding, modelo, versao_prompt, vigencia, produto]; tempo_real: nao_cachear':'[embedding]'),
  'observabilidade:',
  '  tracing: '+c.tracing+'   metricas: '+c.tracing+'   log_texto_usuario: false',
  '# estimativa: pesos '+v.w.toFixed(1)+' GB + KV '+v.kv.toFixed(2)+' GB + 0,5 = '+v.tot.toFixed(1)+' GB · ~'+Math.round(v.tps)+' tok/s'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,v=vram(c),t=[];
  if(!c.tracing)return 'Sem tracing e sem métricas: os pedidos passam, mas você não sabe quanto demoram, quanto custam nem quantos erram. Ligue a observabilidade para ler o palco.';
  if(P.c.resp)t.push(`p95 <b>${p95(P).toFixed(1)} s</b> (SLO ${SLO} s), acerto <b>${acc(P)}%</b>, custo <b>US$ ${c1k(P).toFixed(2)}</b> por 1.000 perguntas (preços hipotéticos).`);
  if(v.ctx<IN_FIX+IN_VAR+OUT)t.push(`<b>num_ctx ${v.ctx}</b> não comporta o prompt com RAG e tools: respostas locais quebram (lição da F6b).`);
  if(v.cpu>0)t.push(`Não cabe em 8 GB: <b>${Math.round(v.cpu*100)}%</b> dos pesos na CPU, ~${Math.round(v.tps)} tok/s.`);
  if(P.c.frio)t.push(`<b>${P.c.frio}</b> cold start(s) de ~25 s: o modelo foi descarregado.`);
  if(P.c.hitErr)t.push(`<b>${P.c.hitErr}</b> hit(s) errado(s) do cache semântico: pergunta parecida, resposta diferente.`);
  if(s.ult&&s.ult.spans)t.push('Último trace: '+s.ult.spans.map(x=>x[0]+' '+x[1].toFixed(1)+' s').join(' → ')+'.');
  return t.join(' ')||'Aguardando perguntas.'}
};

/* ---------- conteúdo ---------- */
const CONCEPTS=[
 ['Métricas × logs × traces','OBSERVABILIDADE','Os três pilares de observabilidade.','Métricas: números agregados e baratos (p95, taxa de erro). Logs: eventos discretos com contexto (<code>llm_resposta_recebida</code>). Traces: o caminho de uma requisição pelas etapas, com duração de cada uma. Para LLM, o trace inclui versão do prompt, trechos, tools e tokens. Padrão aberto: convenções GenAI do OpenTelemetry.','Painel do carro, diário de bordo e gravação da viagem.','<code>assistente.llm.latencia{modelo}</code>, <code>assistente.guardrail.acionado{regra}</code>, <code>assistente.ferramentas.latencia</code>.','Os três, com custos diferentes.'],
 ['Métricas atrás de portas','OBSERVABILIDADE','O domínio não depende de Micrometer: usa portas como <code>MetricasGuardrail</code> e <code>MetricasRag</code>.','Adapters implementam com Micrometer. Use cases continuam Java puro e trocar a stack não mexe no núcleo.','A tomada da parede, de novo.','<code>MicrometerMetricasRag implements MetricasRag</code>.','Arquitetura hexagonal.'],
 ['Latência de cauda (p95, p99)','OBSERVABILIDADE','Percentis altos mostram a experiência dos piores casos.','Média esconde a cauda. Na F6b: p50 6,2 s, p95 17,5 s. A cauda vem de cold start, tools lentas, respostas longas e retries. Orçamentos de tempo limitam a cauda.','A fila do banco: a média é 5 min, mas alguém esperou 40.','SLO: p95 &lt; 15 s.','Sempre reporte percentis.'],
 ['Observabilidade com privacidade','OBSERVABILIDADE','Ver o suficiente sem expor o usuário.','O projeto loga tamanho da pergunta, modelo, latência, regra de guardrail e classe de exceção, nunca o texto. Tracing de LLM costuma guardar prompts: mascaramento, retenção curta, acesso restrito. Tags de métrica nunca com texto livre (cardinalidade).','Prontuário trancado.','<code>pergunta.tamanho=87</code>, não a pergunta.','Sempre; LGPD.'],
 ['Tokens e custo','CUSTO','Custo hospedado ≈ tokens de entrada × preço de entrada + tokens de saída × preço de saída.','RAG e tools aumentam a entrada; duas fases dobram as chamadas. Local, o custo é tempo de GPU e energia. Medir tokens por pergunta é o que permite comparar com um provedor na hora de decidir (ADR 0003: trocar por papel, com evidência).','Conta de luz: kWh × tarifa.','6.000 tokens de entrada + 300 de saída por pergunta (estimativa).','Antes de escalar ou trocar de provedor.'],
 ['Cache de prompt (prefixo)','CUSTO','O provedor reaproveita o processamento de um prefixo idêntico entre chamadas.','Prompt de sistema, definições de tools e documentos fixos vêm primeiro; o que muda vai no fim. Na API da Anthropic, ler do cache custa ~10% do preço de entrada e gravar ~1,25× (TTL padrão de 5 min); outros provedores têm regras próprias, algumas automáticas (estado em dez/2026, confira a página de preços). Também reduz a latência do prefill. Localmente, o Ollama/llama.cpp reaproveita o KV do prefixo enquanto o modelo está carregado.','Deixar a massa-mãe pronta: só o recheio muda.','Prefixo estável de 4.000 tokens a 10% do preço.','Prompts longos e repetidos.'],
 ['Cache exato × cache semântico','CUSTO','Exato: mesma pergunta, mesma resposta. Semântico: pergunta parecida (embedding acima de um limiar) reaproveita a resposta.','Semântico pega paráfrases, mas erra: “margem do BPC” e “margem do RGPS” são muito parecidas e têm respostas diferentes. Precisa de limiar alto, chave com contexto (modelo, versão do prompt, vigência, produto) e invalidação quando o corpus muda. Dado em tempo real ou personalizado não se cacheia. Cache de prompt é outra coisa: reaproveita processamento, não a resposta.','“Já te expliquei isso”, só quando é mesmo a mesma pergunta.','“Qual a taxa do Banco X hoje?” nunca vem do cache.','Alto volume de perguntas repetidas e respostas estáveis.'],
 ['Roteamento de modelo','CUSTO','Mandar cada pergunta para o modelo mais barato que resolve.','Simples → modelo pequeno/local; complexa → modelo grande. O roteador pode ser regra, classificador (o LoRA da F8) ou um modelo pequeno. Mede-se com eval por classe: roteamento que erra a classe manda pergunta difícil para modelo fraco.','Triagem no pronto-socorro.','70% das perguntas no qwen3:8b local, 30% numa API grande.','Volume alto e mistura de dificuldades.'],
 ['Parâmetros, bits e VRAM','LOCAL','Tamanho em memória = parâmetros × bits por parâmetro ÷ 8.','FP16/BF16 usam 2 bytes por peso: 8B ≈ 16 GB; Q8 ≈ 8,7 GB; Q4_K_M ≈ 5 GB. A conta vem antes de baixar o modelo. VRAM é ~10× mais rápida que a RAM: o que não cabe vai para a CPU e fica lento (offload).','Fotos em RAW, JPEG alto e JPEG comprimido.','qwen3:8b Q4: 8,2 B × 4,85 bits ÷ 8 ≈ 5,0 GB.','Sempre, para saber se cabe.'],
 ['Quantização (GGUF, Q4_K_M, Q8_0)','LOCAL','Pesos com menos bits, por blocos, com escalas para reconstruir valores aproximados.','Formatos “K” do llama.cpp dão mais bits às partes sensíveis. Q4_K_M é o padrão do Ollama para a maioria dos modelos. Abaixo de 4 bits a qualidade cai rápido, principalmente em raciocínio e formato.','Arredondar preços para 10 centavos × para 10 reais.','Modelos pequenos quantizados erram mais o JSON: o service valida e tenta de novo.','Para caber; se sobrar memória, mais bits ou modelo maior.'],
 ['KV cache e contexto','LOCAL','Chaves e valores da atenção de todos os tokens anteriores, guardados para não recalcular.','≈ 2 × camadas × cabeças KV × dimensão × bytes × tokens. qwen3:8b (36 camadas, 8 cabeças KV, 128, FP16): ~144 KB por token, ~1,2 GB em 8.192 tokens. Na F6b, o contexto padrão de 4.096 estourou com tools e o Ollama travou: <code>num_ctx: 8192</code> e <code>num_predict: 800</code>.','O rascunho da prova: quanto mais escreveu, mais papel na mesa.','Dobrar num_ctx dobra o KV.','RAG e tools aumentam muito o contexto.'],
 ['Prefill × decode, cold start e thinking','LOCAL','Prefill processa o prompt em paralelo; decode gera um token por vez, limitado pela largura de banda.','Tokens/s ≈ largura de banda ÷ bytes dos pesos: a RTX 4060 Ti (288 GB/s) tem teto teórico de ~55 tok/s para 5 GB. Cold start: a primeira chamada carrega os pesos (24,8 s no smoke × mediana 6,1 s); keep_alive mantém o modelo. Thinking (qwen3) aumenta tokens e latência: o projeto usa <code>think: false</code>.','Ler a pergunta de uma vez × escrever à mão palavra por palavra.','Eval com três modelos disputando a GPU: 22% de 503.','Para entender e controlar latência.'],
 ['Escolha por papel','LOCAL','Chat, embedding e juiz são tarefas diferentes, com modelos diferentes.','Chat precisa seguir formato e chamar tools; embedding precisa ser multilíngue; juiz deve ser diferente (e idealmente maior) que o avaliado. Projeto: qwen3:8b (chat/tools), bge-m3 (embedding), qwen3:14b (juiz).','Time com especialistas, não um faz-tudo.','bge-m3: “margem consignável” × “limite de desconto INSS” = 0,58; × “receita de bolo” = 0,35.','Ao montar o stack.']];
const fl=(rows,foco)=>rows.map((r,i)=>({t:r[2],d:'<b>'+r[0]+' → '+r[1]+'</b><br>'+r[3],code:r[4],foco:foco[i]&&foco[i][0],caminho:foco[i]&&foco[i][1],tipo:foco[i]&&foco[i][2]}));

window.TEMA={
id:'llmops',titulo:'LLMOps: custo, latência e modelos locais',curto:'LLMOps',alvo:4,
premissa:'Nível assumido: intermediário. Projeto de exemplo: Assistente Consignado local-first (RTX 4060 Ti 8 GB). Preços de API são hipotéticos; durações vêm das medições do projeto; fórmulas de VRAM são estimativas. Estado em dez/2026.',
palco,
inicio:{titulo:'Em produção, a pergunta é: quanto custa, quanto demora, quando erra e por quê?',
 lead:'LLMOps é operar um sistema com LLM: medir cada pergunta por dentro (métricas e traces), controlar custo (tokens, cache de prompt, cache semântico, roteamento de modelo) e latência (cauda, cold start), e saber o que cabe na sua GPU quando o modelo é local.',
 pontos:[['Por que existe','Respostas variam, custam por token e dependem de várias etapas. Sem visibilidade, latência e recusas sobem em silêncio; sem conta de VRAM, o modelo vai para a CPU e fica 3× mais lento.'],
  ['Que problema resolve','Latência alta sem saber onde, custo crescendo, chamadas repetidas pagando de novo, modelo que não cabe, contexto que estoura.'],
  ['Onde se usa','Toda aplicação com LLM em produção; desenvolvimento local; dados sensíveis; ambientes sem internet.'],
  ['As alavancas','Observar (traces, p95) · cortar tokens (cache de prompt, RAG enxuto) · não chamar (cache semântico) · chamar o modelo certo (roteamento) · caber na GPU (quantização, num_ctx).']]},
labIntro:'Mexa nos controles. O llm.yml muda junto. Abaixo, a cascata (trace) da última pergunta, a calculadora de VRAM e a tabela do cache semântico dos labs antigos.',

context:[
 {titulo:'Às cegas',cfg:{tracing:false,keepAlive:false,rotear:false,local:true},
  texto:'Tudo roda, mas sem tracing nem métricas. Alguém reclama que “às vezes demora meio minuto”. Onde?',olhe:'os contadores dizendo “sem métrica”.',foco:['obs']},
 {titulo:'Liga o tracing: cold start',cfg:{tracing:true,keepAlive:false,rotear:false,local:true},
  texto:'O trace mostra: metade das chamadas carrega os pesos de novo (~25 s). keep_alive resolve. O p95 conta a história que a média esconde.',olhe:'a janela com respostas violeta e o p95 alto; a leitura do Lab mostra o trace.',foco:['local','gpu']},
 {titulo:'14B em Q8 não cabe',cfg:{modelo:2,bits:2,rotear:false,local:true},
  texto:'Pesos de ~15,7 GB numa GPU de 8 GB: metade vai para a CPU. A velocidade cai para poucos tokens por segundo.',olhe:'CPU/RAM vermelha e VRAM acima de 8 GB.',foco:['gpu','cpu']},
 {titulo:'Tudo na API grande',cfg:{rotear:false,local:false,promptCache:false},
  texto:'Qualidade alta, latência ok, mas cada pergunta paga 6.000 tokens de entrada. O prefixo de 4.000 é sempre igual.',olhe:'o custo por 1.000 perguntas.',foco:['api']},
 {titulo:'Cache de prompt e roteamento',cfg:{rotear:true,promptCache:true},
  texto:'Prefixo estável cacheado a ~10% do preço; perguntas simples vão para o 8B local, complexas para a API. Custo despenca sem perder acerto.',olhe:'o custo caindo e o acerto se mantendo.',foco:['router','api','local']},
 {titulo:'Cache semântico com e sem contexto',cfg:{limiar:86,ctxKey:false,repetidas:60},
  texto:'Limiar baixo e chave só de similaridade: “margem do BPC” recebe a resposta do RGPS, e a taxa de ontem sai como de hoje. Chave com contexto e limiar alto corrigem.',olhe:'hits errados (vermelho) saindo do cache.',foco:['cache']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Essência','<p>Em produção, a pergunta não é “funciona?”, e sim <b>“quanto custa, quanto demora, quando erra e por quê?”</b>. Métricas respondem o quanto; traces respondem o porquê de uma pergunta específica.</p><p>Rodar um LLM local é, antes de tudo, <b>um problema de memória</b>: pesos e KV cache precisam caber na VRAM, e a velocidade de geração é limitada pela largura de banda.</p>'],
  ['Componentes','<ul><li><b>Métricas</b>: <code>assistente.llm.latencia</code>, <code>.falhas</code>, <code>assistente.guardrail.acionado</code>, <code>assistente.rag.*</code>, <code>assistente.ferramentas.*</code>.</li><li><b>Logs estruturados</b>: JSON (ECS), eventos de negócio, sem dados pessoais.</li><li><b>Tracing de LLM</b>: árvore de spans por pergunta (F9).</li><li><b>Custo</b>: tokens × preço; local é energia, mas medir prepara a troca.</li><li><b>Cache de prompt</b> e <b>cache semântico</b> (F9).</li><li><b>Roteamento</b> por complexidade.</li><li><b>SLOs</b>: p95 &lt; 15 s, erro &lt; 1%.</li><li><b>Ollama</b>: serve GGUF com <code>/api/chat</code>, <code>/api/embed</code>; Spring AI tem cliente.</li></ul>'],
  ['No projeto','<p>Métricas Micrometer e logs JSON em F1, F2, F6a e F6b. Tracing de LLM, cache semântico e stack self-hosted ficam para a F9. Stack local: qwen3:8b (chat/tools), bge-m3 (embedding), qwen3:14b (juiz) no Ollama de uma RTX 4060 Ti 8 GB.</p>'],
  ['Trilha de 30 min por dia (6 dias)','<ol><li>Contexto + Passos “o que o Ollama faz”.</li><li>Lab: calculadora de VRAM e presets de memória.</li><li>Passos “trace de uma pergunta”.</li><li>Lab: cache semântico e roteamento.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONCEPTS.map(c=>[c[0]+' <span class="chip '+(c[1]==='LOCAL'?'mid':c[1]==='CUSTO'?'fail':'ok')+'">'+c[1]+'</span>',`<p><b>Definição.</b> ${c[2]}</p><p class="muted">${c[3]}</p><p><b>Analogia.</b> ${c[4]}</p><p><b>Exemplo.</b> ${c[5]}</p><p class="muted"><b>Quando usar.</b> ${c[6]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Monitorar × avaliar','Monitorar mede o sistema em produção; avaliar mede qualidade num dataset. Complementares.'],
  ['Cache de prompt × cache semântico','Prompt: reaproveita o processamento de um prefixo; a resposta é nova. Semântico: devolve uma resposta antiga para pergunta parecida.'],
  ['Cache do BCB × cache semântico','Cache de dados de API por chave exata × respostas do LLM por similaridade.'],
  ['VRAM × RAM','VRAM é ~10× mais rápida. O que não cabe vai para a RAM e fica lento.'],
  ['Parâmetros × contexto','Parâmetros são fixos; contexto consome memória extra no KV cache.'],
  ['Smoke test × eval','Smoke descarta candidatos; eval mede e decide.']]}],

passosCfg:{},
passos:[
 {titulo:'O que o Ollama faz',passos:fl([
  ['Spring AI','Ollama','POST /api/chat','Modelo, mensagens e opções.','{ "model":"qwen3:8b", "think":false, "format":"json",\n  "options":{"temperature":0,"num_ctx":8192,"num_predict":800},\n  "messages":[{"role":"system","content":"..."},{"role":"user","content":"..."}] }'],
  ['Disco','VRAM','Carrega (se frio)','GGUF de ~5 GB para a VRAM + KV reservado para o num_ctx. Cold start: 24,8 s no smoke.','VRAM livre: 8 GB → pesos 5,0 + KV 1,2 + overhead ~0,5 = ~6,7 GB'],
  ['Texto','Tokens','Tokeniza','Português costuma gastar mais tokens por palavra que inglês.'],
  ['Tokens','KV cache','Prefill','Processa o prompt em paralelo e preenche o KV. RAG de 9.000 caracteres pesa aqui; prefixo repetido pode ser reaproveitado.'],
  ['KV','Token','Decode','Um token por vez, lendo todos os pesos: limitado pela largura de banda (288 GB/s). Para em EOS ou em num_predict.'],
  ['Ollama','Spring AI','Resposta','Texto e métricas de duração e tokens. O modelo fica carregado (keep_alive).','{ "message":{"role":"assistant","content":"{...}"}, "eval_count":142, "total_duration":6100000000 }']],
  [[['router','local'],['router','local']],[['gpu'],['local','gpu'],'mid'],[['local']],[['gpu'],['local','gpu']],[['gpu','local'],['gpu','local']],[['router'],['local','router','gw','user']]])},
 {titulo:'Trace de uma pergunta',intro:'Como seria na F9; algumas métricas já existem.',passos:fl([
  ['HTTP','Span raiz','POST /perguntas','Id de trace propagado; atributos: versão do prompt, modelo, tamanho da pergunta (não o texto).'],
  ['Gateway','Cache','Consulta o cache semântico','Chave com contexto; tempo real nunca.'],
  ['Embedding','pgvector','Retrieval','Latência, número de trechos, melhor score (<code>assistente.rag.retrieval.latencia</code>).'],
  ['Roteador','Modelo','LLM fase 1','Tokens de entrada e saída, modelo, duração, tool calls.'],
  ['Tool','BCB','Tool','Status, cache hit, tentativas (<code>assistente.ferramentas.latencia</code>).'],
  ['Guardrails','Exportar','Fase 2, guardrails e exportação','Span da fase 2, evento de guardrail, exportação para stack self-hosted (OpenTelemetry + Grafana ou Langfuse), sem custo (ADR 0003).']],
  [[['user','gw'],['user','gw']],[['cache'],['gw','cache']],[['router']],[['local'],['gw','router','local']],[['api']],[['obs'],['cache','obs']]])}],

cenarios:[
 Q('keep_alive desligado, tudo no modelo local. O que acontece com o p95?',['Fica igual','Dispara: metade das chamadas paga cold start de ~25 s','Cai','Vira erro'],1,
  'Cada recarga lê os pesos do disco. A média até disfarça; o p95 não.',
  {titulo:'Cold start',situacao:'Modelo descarrega quando ocioso.',skill:'obs',setup:{keepAlive:false,rotear:false,local:true,tracing:true},rotulo:'cold start',ate:P=>(P.c.frio||0)>=3,tempo:20,resultado:P=>`${P.c.frio||0} cold starts; p95 ${p95(P).toFixed(1)} s.`,
   erros:['Medir latência com o modelo frio e concluir que o modelo é lento.']}),
 Q('Qwen3 14B em Q8 numa GPU de 8 GB. Qual a velocidade?',['Igual ao 8B','Bem mais lenta: parte dos pesos na CPU','Mais rápida','Não carrega'],1,
  'Pesos ~15,7 GB; metade vai para a RAM (~60 GB/s). No projeto, o 14B em Q4 já teve mediana de 17,4 s.',
  {titulo:'Não cabe',situacao:'14B Q8, sem roteamento.',skill:'vram',setup:{modelo:2,bits:2,rotear:false,local:true},rotulo:'14B Q8',ate:P=>(P.c.resp||0)>=4,tempo:16,resultado:P=>`p95 ${p95(P).toFixed(1)} s; ~${Math.round(vram(P.cfg).tps)} tok/s.`,
   erros:['Calcular só os pesos e esquecer o KV.','Escolher pelo leaderboard.']}),
 Q('num_ctx 4.096 com RAG e tools (~6.300 tokens por chamada). O que acontece?',['Funciona','Respostas quebram: o contexto estoura','Fica mais rápido','Nada'],1,
  'Lição da F6b: o Ollama travou com o padrão de 4.096. Defina num_ctx e num_predict.',
  {titulo:'Contexto 4k',situacao:'num_ctx 4.096.',skill:'vram',setup:{ctx:12,rotear:false,local:true},rotulo:'4k',ate:P=>(P.c.resp||0)>=5,tempo:16,resultado:P=>`Acerto ${acc(P)}% em ${P.c.resp||0}.`,
   erros:['Aumentar o contexto sem recalcular o KV.']}),
 Q('Limiar 0,86 e chave só de similaridade, 60% de perguntas parecidas. O que aparece?',['Só ganho','Hits errados: BPC com resposta do RGPS, taxa de ontem','Nenhum hit','Erro'],1,
  'Similaridade alta ≠ mesma resposta. Chave com contexto, limiar alto, nunca tempo real.',
  {titulo:'Cache sem contexto',situacao:'Limiar baixo, chave sem contexto.',skill:'cache',setup:{limiar:86,ctxKey:false,repetidas:60},rotulo:'cache ingênuo',ate:P=>(P.c.hitErr||0)>=2,tempo:18,resultado:P=>`${P.c.hits||0} hits, ${P.c.hitErr||0} errados.`,
   erros:['Medir só a taxa de hit.']}),
 Q('Tudo na API grande, sem cache de prompt. Quanto custa?',['Quase nada','Caro: 6.000 tokens de entrada em cada pergunta','Igual ao local','Grátis'],1,
  'O prefixo de 4.000 tokens é igual em toda chamada: cache de prompt corta ~90% dele; roteamento manda o simples para o local.',
  {titulo:'Tudo na API',situacao:'Sem roteamento, sem cache de prompt.',skill:'custo',setup:{rotear:false,local:false,promptCache:false,cacheSem:false},rotulo:'tudo API',ate:P=>(P.c.resp||0)>=6,tempo:14,resultado:P=>`US$ ${c1k(P).toFixed(2)} por 1.000 perguntas (preços hipotéticos).`,
   erros:['Trocar de modelo inteiro em vez de medir onde estão os tokens.']}),
 Q('Sem tracing nem métricas. Quantas respostas estouraram o SLO?',['Dá para saber pelo log','Não dá para saber','Nenhuma','Todas'],1,
  'Sem métrica, você só descobre pela reclamação do usuário.',
  {titulo:'Às cegas',situacao:'Observabilidade desligada.',skill:'obs',setup:{tracing:false,keepAlive:false,rotear:false,local:true},rotulo:'às cegas',ate:P=>(P.c.resp||0)>=4,tempo:14,resultado:P=>`O palco sabe: ${P.c.lento||0} acima do SLO. Seu painel: “sem métrica”.`,
   erros:['Logar o texto da pergunta “para depurar”.']})],

skills:[
 {id:'vram',nome:'VRAM, quantização e contexto',curto:'VRAM',
  main:Q('14B em Q8 numa GPU de 8 GB. O que o palco mostra?',['Tudo azul','CPU/RAM vermelha e respostas lentas','Erro de rede'],1,'Offload.',
   {setup:{modelo:2,bits:2,rotear:false,local:true},rotulo:'14B Q8',ate:P=>(P.c.resp||0)>=3,tempo:16,resultado:P=>`p95 ${p95(P).toFixed(1)} s.`}),
  nar:Q('Quanto ocupam os pesos de um 8B em FP16?',['~4 GB','~8 GB','~16 GB'],2,'8 B × 2 bytes.'),
  devil:Q('Sobrou 1 GB de VRAM. Melhor dobrar o num_ctx “por garantia”, certo?',['Certo','Não: KV dobra (~1,2 → 2,4 GB) e estoura; dimensione pelo prompt real (RAG + tools + saída)','Tanto faz'],1,'KV cresce linear.'),
  explica:'Memória ≈ <b>pesos</b> (parâmetros × bits ÷ 8) + <b>KV</b> (2 × camadas × cabeças KV × 128 × 2 bytes × tokens) + overhead. Não cabe → offload para CPU, poucos tok/s. Contexto menor que o prompt → quebra. Q4_K_M é o equilíbrio para 8 GB.',
  reteste:Q('Por que a geração depende mais da largura de banda que do poder de cálculo?',['O decode lê todos os pesos a cada token','O tokenizador é lento','O Ollama não usa GPU'],0,''),
  tarefa:{texto:'Servindo <b>tudo no modelo local</b>, chegue a <b>10 respostas</b> com <b>p95 ≤ 15 s</b> e acerto ≥ 85%.',setup:{modelo:2,bits:2,ctx:12,rotear:false,local:true,complexas:10,cacheSem:false},restricao:c=>!c.rotear&&c.local,check:P=>(P.c.resp||0)>=10&&P.s.lat.length>=10&&p95(P)<=SLO&&acc(P)>=85,
   dica:'Três coisas: tamanho do modelo, bits e num_ctx (o prompt tem ~6.300 tokens).',ok:'Cabe, responde rápido e não estoura o contexto.'}},
 {id:'obs',nome:'Observabilidade e latência de cauda',curto:'Observabilidade',
  main:Q('keep_alive desligado. O que o p95 mostra?',['Normal','Muito alto: cold starts','Zero'],1,'Cauda.',
   {setup:{keepAlive:false,rotear:false,local:true,tracing:true},rotulo:'cold start',ate:P=>(P.c.frio||0)>=2,tempo:18,resultado:P=>`p95 ${p95(P).toFixed(1)} s, ${P.c.frio||0} cold starts.`}),
  nar:Q('Qual métrica mostra os piores casos?',['Média','p95/p99','Mínimo'],1,''),
  devil:Q('Para depurar melhor, vamos logar o texto da pergunta, certo?',['Certo','Não: LGPD; logue tamanho, modelo, latência e regra; tracing com mascaramento e retenção curta','Só em homologação'],1,''),
  explica:'Três pilares: <b>métricas</b> (p95, erro), <b>logs</b> (eventos sem dado pessoal), <b>traces</b> (spans por etapa, com tokens). Métricas atrás de portas (hexagonal). SLOs com alerta. Cold start: keep_alive e aquecimento antes de medir.',
  reteste:Q('A primeira chamada levou 24,8 s e as seguintes ~6 s. Causa?',['Prompt mudou','Cold start','Internet'],1,''),
  tarefa:{texto:'Ligue a observabilidade e leve o <b>p95 a ≤ 15 s</b> em 10 respostas, servindo tudo local.',setup:{tracing:false,keepAlive:false,rotear:false,local:true,complexas:10},restricao:c=>!c.rotear&&c.local,check:P=>P.cfg.tracing&&(P.c.resp||0)>=10&&P.s.lat.length>=10&&p95(P)<=SLO,
   dica:'Com o tracing ligado, o trace da última pergunta mostra o span culpado.',ok:'Viu a causa e corrigiu.'}},
 {id:'cache',nome:'Cache semântico',curto:'Cache',
  main:Q('Limiar 0,86, chave sem contexto. O que sai do cache?',['Só acertos','Hits errados','Nada'],1,'',
   {setup:{limiar:86,ctxKey:false,repetidas:60},rotulo:'cache ingênuo',ate:P=>(P.c.hitErr||0)>=2,tempo:18,resultado:P=>`${P.c.hitErr||0} errados de ${P.c.hits||0}.`}),
  nar:Q('“Qual a taxa do Banco X hoje?” deve ir para o cache semântico?',['Sim','Não: tempo real','Só com limiar 0,99'],1,''),
  devil:Q('Limiar 0,99 elimina todo risco, então é o ideal, certo?',['Certo','Não: quase não acerta nada; o equilíbrio vem de limiar alto + chave com contexto + invalidação, medido','Certo, com mais memória'],1,''),
  explica:'Semântico reaproveita resposta por similaridade. Riscos: pares parecidos com respostas diferentes (BPC × RGPS, junho × hoje) e dado em tempo real. Defesas: <b>limiar alto</b>, <b>chave com contexto</b> (modelo, versão do prompt, vigência, produto), <b>não cachear tempo real</b>, invalidar quando o corpus muda.',
  reteste:Q('Por que “margem do BPC” não reaproveita “margem do RGPS”?',['Similaridade baixa','Similaridade alta, respostas diferentes (30% × 35%)','Cache vencido'],1,''),
  tarefa:{texto:'Com <b>60% de perguntas parecidas</b>, consiga <b>5 hits</b> do cache sem <b>nenhum hit errado</b>.',setup:{limiar:86,ctxKey:false,repetidas:60,cacheSem:true},restricao:c=>c.cacheSem,check:P=>(P.c.hits||0)>=5&&!(P.c.hitErr),
   dica:'Chave com contexto e limiar mais alto (0,92–0,95). Depois “Reiniciar palco”.',ok:'Economia sem resposta trocada.'}},
 {id:'custo',nome:'Custo: tokens, cache de prompt e roteamento',curto:'Custo',
  main:Q('Tudo na API, sem cache de prompt. O custo por 1.000…',['É baixo','É o mais alto possível aqui','É zero'],1,'',
   {setup:{rotear:false,local:false,promptCache:false,cacheSem:false},rotulo:'tudo API',ate:P=>(P.c.resp||0)>=5,tempo:14,resultado:P=>`US$ ${c1k(P).toFixed(2)}/1k.`}),
  nar:Q('O que o cache de prompt reaproveita?',['A resposta','O processamento de um prefixo idêntico','Os embeddings'],1,''),
  devil:Q('Para baixar custo, basta mandar tudo para o modelo local, certo?',['Certo','Não: perguntas complexas pioram; roteie por complexidade e meça acerto por classe','Certo, com 14B'],1,''),
  explica:'Custo ≈ entrada × preço + saída × preço. Alavancas: <b>prefixo estável</b> com cache de prompt (~10% do preço de entrada na leitura, na API da Anthropic), <b>roteamento</b> (simples → local, complexa → grande), <b>cache semântico</b> (não chamar), RAG enxuto. Sempre com eval para não trocar custo por qualidade.',
  reteste:Q('Onde colocar as partes que mudam no prompt para aproveitar o cache de prompt?',['No começo','No fim','Tanto faz'],1,''),
  tarefa:{texto:'Com <b>30% de perguntas complexas</b>, chegue a <b>12 respostas</b> com <b>acerto ≥ 90%</b> e <b>custo ≤ US$ 8 por 1.000</b>.',setup:{rotear:false,local:false,promptCache:false,cacheSem:false,complexas:30},restricao:c=>c.complexas>=30&&!c.cacheSem,check:P=>(P.c.resp||0)>=12&&acc(P)>=90&&c1k(P)<=8,
   dica:'Prefixo cacheado e o simples no local. “Reiniciar palco”.',ok:'Custo baixo sem perder qualidade.'}},
 {id:'papel',nome:'Escolha de modelo por papel',curto:'Por papel',
  main:Q('Só o modelo 3B local, 50% complexas. O acerto…',['Fica alto','Cai: modelo fraco nas complexas','Não muda'],1,'',
   {setup:{modelo:0,rotear:false,local:true,complexas:50},rotulo:'3B',ate:P=>(P.c.resp||0)>=6,tempo:16,resultado:P=>`Acerto ${acc(P)}%.`}),
  nar:Q('Por que o juiz das evals deveria ser diferente do modelo do chat?',['Velocidade','Reduzir a autopreferência','Não precisa'],1,''),
  devil:Q('O leaderboard diz que o modelo X é o melhor. Uso ele, certo?',['Certo','Não: benchmarks públicos são em inglês e outras tarefas; smoke e eval no seu caso de uso, com o seu hardware','Certo, se couber'],1,''),
  explica:'Papéis: <b>chat/tools</b> (formato, escopo, tool certa), <b>embedding</b> (multilíngue), <b>juiz</b> (diferente e maior). Smoke test descarta (no projeto: qwen3:8b sem erro de escopo; llama3.1 errou “Copa 2002”; 14B não cabe); eval decide.',
  reteste:Q('No smoke do projeto, por que o qwen3:8b e não o llama3.1:8b (mais rápido)?',['Era maior','Único 8B sem erro de escopo, e cabe','Era mais barato'],1,''),
  tarefa:{texto:'Com <b>50% de complexas</b> e o <b>modelo 3B</b>, chegue a <b>10 respostas</b> com acerto ≥ 85% e p95 ≤ 15 s.',setup:{modelo:0,rotear:false,local:true,complexas:50,cacheSem:false},restricao:c=>c.complexas>=50,check:P=>(P.c.resp||0)>=10&&acc(P)>=85&&P.s.lat.length>=10&&p95(P)<=SLO,
   dica:'Cada pergunta para o modelo que resolve.',ok:'Modelo certo para cada papel.'}}],

diagnostico:[
 Q('Um 8B em Q4_K_M ocupa cerca de…',['~2 GB','~5 GB','~16 GB','~30 GB','Não sei'],1,'',{skill:'vram'}),
 Q('Qual métrica mostra a experiência dos piores casos?',['Média','p95','Contagem','Mínimo','Não sei'],1,'',{skill:'obs'}),
 Q('Dado em tempo real deve ir para o cache semântico?',['Sim','Não','Só com limiar alto','Só à noite','Não sei'],1,'',{skill:'cache'}),
 Q('Cache de prompt reaproveita…',['A resposta','O processamento de um prefixo idêntico','O embedding','Nada','Não sei'],1,'',{skill:'custo'}),
 Q('O juiz das evals idealmente é…',['O mesmo modelo do chat','Diferente e maior','O menor possível','Qualquer um','Não sei'],1,'',{skill:'papel'})],

final:{pergunta:Q('Olhe o palco: às cegas, 14B em F16, contexto 4k, tudo local e cache ingênuo. O que primeiro?',['Trocar para um modelo maior','Ligar observabilidade para ver onde está o problema, depois memória, roteamento e cache','Aumentar o limiar','Mais GPU'],1,'Sem medir, você otimiza no escuro.',
  {setup:{tracing:false,modelo:2,bits:3,ctx:12,rotear:false,local:true,keepAlive:false,cacheSem:true,limiar:86,ctxKey:false,promptCache:false,complexas:30,repetidas:40},rotulo:'operação em pane',tempo:5}),
 tarefa:{texto:'Com <b>30% de complexas</b> e <b>40% de perguntas parecidas</b>: tracing ligado, 15 respostas, <b>p95 ≤ 15 s</b>, <b>acerto ≥ 85%</b>, <b>custo ≤ US$ 8/1.000</b> e <b>nenhum hit errado</b>.',
  setup:{tracing:false,modelo:2,bits:3,ctx:12,rotear:false,local:true,keepAlive:false,cacheSem:true,limiar:86,ctxKey:false,promptCache:false,complexas:30,repetidas:40},restricao:c=>c.complexas>=30&&c.repetidas>=40,
  check:P=>P.cfg.tracing&&(P.c.resp||0)>=15&&P.s.lat.length>=15&&p95(P)<=SLO&&acc(P)>=85&&c1k(P)<=8&&!(P.c.hitErr),
  dica:'Tracing, 8B Q4, num_ctx 8k, keep_alive, roteamento, cache de prompt, chave com contexto e limiar ~0,94. “Reiniciar palco”.',ok:'Operação medida, barata e rápida.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (do simples ao complexo)',blocos:[{tipo:'acordeao',intro:'Cases 2, 4 e 5 são do projeto pessoal; os demais hipotéticos.',itens:[
  ['Case 1 · Latência subiu na segunda-feira (hipotético)','<p><b>Problema.</b> Média igual, p95 dobrou, sem deploy.</p><ol><li>p95 por etapa (spans).</li><li>Tool externa com timeout frequente.</li><li>Circuit breaker e cache ajustados.</li></ol><div class="callout"><b>Aprendizado.</b> Percentil por etapa acha o culpado.</div>'],
  ['Case 2 · Observabilidade do assistente (projeto)','<p><b>Problema.</b> Saber o que os guardrails barram e onde está a latência sem logar dados pessoais.</p><ol><li>Métricas por porta.</li><li>Eventos de negócio em JSON.</li><li>Nada de texto do usuário em log.</li><li>Tracing com tokens na F9.</li></ol><div class="callout"><b>Aprendizado.</b> Observabilidade nasce junto com a feature.</div>'],
  ['Case 3 · Custo explodiu com RAG (hipotético)','<p><b>Contexto.</b> Assistente hospedado passou a mandar 8 trechos por pergunta; custo triplicou. <b>Restrição.</b> Qualidade não pode cair.</p><ol><li>Medir tokens por etapa.</li><li>Reduzir topK e teto de caracteres com eval.</li><li>Cache de prompt no prefixo fixo.</li><li>Cache semântico para FAQs estáveis, com chave de contexto.</li><li>Modelo menor para classificar intenção.</li><li>Alertas de custo por dia.</li></ol><div class="callout"><b>Aprendizado.</b> Custo é métrica de produto.</div>'],
  ['Case 4 · Smoke test de modelos (projeto, Onda 0)','<p><b>Problema.</b> Três candidatos, uma GPU de 8 GB, sem orçamento para API.</p><ol><li>8 casos que representam o produto (JSON, escopo, tool).</li><li>Temperatura 0 e <code>think: false</code>.</li><li>Medir JSON válido, escopo, tool certa e latência.</li><li>Escolher por papel, provisório até as evals.</li></ol><div class="callout"><b>Aprendizado.</b> Um smoke pequeno e honesto evita semanas com o modelo errado.</div>'],
  ['Case 5 · Eval noturna com GPU compartilhada (projeto)','<p><b>Problema.</b> 22% de 503: chat, embedding e juiz se expulsando da VRAM.</p><ol><li>Primeiro todas as respostas, depois todas as notas do juiz.</li><li>Aquecer o modelo antes de medir.</li><li>Separar falha de infraestrutura de falha de conteúdo.</li><li>Execução sequencial.</li></ol><p><b>Resultado.</b> 0% de erro de API na comparação F1 × F2.</p><div class="callout"><b>Aprendizado.</b> Em hardware limitado, a ordem das cargas importa.</div>'],
  ['Case 6 · Notebook sem GPU dedicada (hipotético)','<ol><li>8B Q4 ≈ 5 GB cabe na RAM, mas a CPU gera poucos tok/s.</li><li>Testar ~3B em Q4 (~2 GB).</li><li>num_ctx só o necessário; num_predict curto.</li></ol><div class="callout"><b>Aprendizado.</b> Modelo pelo hardware primeiro, qualidade depois.</div>']]}]},
 {tipo:'grupo',titulo:'No projeto: números, decisões e lições',blocos:[
  {tipo:'tabela',titulo:'Smoke test dos modelos (Ollama 0.40.18, RTX 4060 Ti 8 GB)',head:['Modelo','JSON válido','Escopo certo','Tool certa','Mediana / máx'],rows:[['qwen3:8b','6/6','6/6','2/2','6,1 s / 24,8 s'],['llama3.1:8b','6/6','5/6','2/2','4,2 s / 6,8 s'],['qwen3:14b','6/6','6/6','2/2','17,4 s / 21,0 s']],nota:'llama3.1 marcou “Copa 2002” como dentro do escopo. qwen3:14b não cabe inteiro na GPU. Amostra pequena: serve para descartar.'},
  {tipo:'tabela',titulo:'Latências medidas',head:['Situação','Valor'],rows:[['Smoke da Onda 0 (mediana qwen3:8b)','6,1 s'],['Cold start','24,8 s'],['F2 p50 / p95','9,8 s / 11,1 s'],['F6b p50 / p95','6,2 s / 17,5 s'],['Olinda a frio','~10–13 s']]},
  {tipo:'lista',titulo:'Métricas e logs já existentes',itens:['F1: <code>assistente.llm.latencia{modelo}</code>, <code>assistente.llm.falhas{modelo,tipo}</code>, <code>assistente.guardrail.acionado{regra}</code>; log <code>llm_resposta_recebida</code> sem o texto.','F2: <code>assistente.rag.retrieval.latencia</code>, <code>.trechos</code>, <code>assistente.rag.sem_contexto</code>, <code>.falhas</code>; log <code>resposta_confianca</code>.','F6a: logs <code>bcb.http</code>, <code>bcb.cache</code>, <code>bcb.circuito_aberto</code>; métricas do Resilience4j.','F6b: <code>assistente.ferramentas.chamadas{ferramenta,status}</code> e <code>.latencia</code>.','F4: eventos <code>elegibilidade_avaliada</code> e <code>simulacao_avaliada</code> sem dados da persona.','F9 (planejada): tracing de LLM, cache semântico, stack self-hosted.','Arquivos: <code>MetricasGuardrail.java</code>, <code>MetricasRag.java</code>, <code>MicrometerMetricasRag.java</code>, <code>scripts/smoke_modelos.py</code>, <code>config/llm.yml</code>, ADR 0003.']},
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Alternativa','Por quê'],rows:[['qwen3:8b para chat e tools','llama3.1:8b','Único 8B sem erro de escopo; cabe.'],['bge-m3 para embedding','só inglês','Multilíngue, 1.024 dimensões.'],['qwen3:14b como juiz','mesmo do chat','Maior; lento mas batch. Risco: mesma família, calibrar com rótulos humanos.'],['Tudo local (ADR 0003)','API hospedada','Custo zero e privacidade; troca por papel com evidência.'],['Métricas por porta','Micrometer no service','Núcleo sem dependência.'],['Logar tamanho, não texto','logar a pergunta','LGPD.'],['Stack self-hosted (F9)','SaaS','Custo zero.']]},
  {tipo:'lista',titulo:'Lições',itens:['Três modelos disputando 8 GB causaram 22% de 503: rode evals com a GPU livre e aqueça antes.','Com tools, o contexto de 4.096 estourou e o Ollama travou: defina num_ctx e num_predict.','O <code>quiet-build.sh</code> mostrava “testes executados: 0” em multi-módulo: até o build precisa ser observado.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['Logar prompts com dados pessoais','Vazamento e LGPD.','alto'],['Cache semântico sem contexto','BPC recebe a resposta do RGPS.','alto'],['Cachear dado em tempo real','Taxa de ontem como de hoje.','alto'],['Ignorar o KV cache','8k de contexto custa ~1,2 GB.','alto'],['Escolher pelo leaderboard','Benchmarks de outra língua e tarefa.','alto'],['Só média de latência','Cauda invisível.','médio'],['Comparar com modelo frio','Inclui carregar pesos.','médio'],['Quantizar demais','Abaixo de 4 bits erra formato.','médio'],['Tags com texto livre','Cardinalidade explode.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Escolha','Ganha','Paga'],rows:[['Tracing completo','Depuração fácil','Armazenamento e privacidade'],['Limiar de cache baixo','Mais hits','Mais respostas trocadas'],['Amostragem de traces','Barato','Perde casos raros'],['Modelo maior (14B)','Melhor raciocínio','3× mais lento se não cabe'],['Q4','Cabe em 8 GB','Leve perda'],['Contexto maior','Mais RAG e tools','VRAM e prefill'],['Local','Custo zero, privacidade','Qualidade abaixo da ponta']]},
  {tipo:'tabela',titulo:'Local × API hospedada',head:['Critério','Local (Ollama)','API hospedada'],rows:[['Custo por chamada','Zero (energia)','Por token'],['Privacidade','Dados não saem','Depende do contrato'],['Qualidade','Boa em 8B, limitada','Estado da arte'],['Latência','Depende da GPU','Rede e fila'],['Escala','Hardware','Elástica']]},
  {tipo:'tabela',titulo:'Precisões',head:['Critério','F16','Q8_0','Q4_K_M'],rows:[['Bits por peso','16','~8,5','~4,8'],['8B ocupa','~16 GB','~8,7 GB','~5 GB'],['Perda','Referência','Mínima','Pequena'],['Cabe em 8 GB','Não','Não','Sim']]},
  {tipo:'tabela',titulo:'Ferramentas de observabilidade',head:['Critério','Micrometer + Prometheus','OpenTelemetry','Tracing de LLM'],rows:[['Foco','Métricas','Traces, métricas, logs','Prompts, tokens, avaliações'],['Self-hosted','Sim','Sim','Algumas (ex.: Langfuse)'],['No projeto','Já usado','Candidato na F9','Candidato na F9']]},
  {tipo:'lista',titulo:'Quando local não serve',itens:['Qualidade de ponta como requisito de negócio sem alternativa local medida.','Picos de tráfego que exigem escalar sem hardware.']}]},
 {tipo:'grupo',titulo:'Modos avançados (peça no chat)',blocos:[{tipo:'lista',itens:['<b>Microscópio:</b> trace completo da pergunta dos 108 meses com tokens e tempos por span.','<b>Microscópio:</b> memória da GPU durante prefill e decode de 50 tokens.','<b>Falhas:</b> cache semântico com limiar 0,85: 5 respostas erradas que ele daria.','<b>Falhas:</b> três modelos disputando 8 GB e quando cada um é descarregado.','<b>Arquiteto:</b> painel de operação da F9: o que medir, onde guardar, quais alertas.','<b>Arquiteto:</b> dimensionar hardware para 20 usuários simultâneos com modelo local.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Métricas, logs e traces · Percentis · Parâmetros e bits · VRAM e largura de banda · Tokens'],['Dependentes','Tokens e custo · Métricas por porta · Privacidade · Quantização · KV cache · Cold start'],['Avançados','Tracing de LLM · Cache de prompt · Cache semântico · Roteamento · SLOs · Offload · Escolha por papel'],['Próximos labs','Fine-tuning (roteador de intenção) · Agentes · Guardrails']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Defina 4 SLOs e os alertas do assistente.',partes:[['Uma resposta possível.','p95 de /perguntas &lt; 15 s; 5xx &lt; 1%; “não encontrei” na categoria norma &lt; 10% (amostra avaliada); guardrail acionado &gt; 2× a média semanal gera investigação.']]},
  {q:'GPU de 12 GB: chat com tools (8k) e embedding no mesmo processo. Que combinação?',partes:[['Uma resposta possível.','8B Q4 (~5 GB) + KV 8k (~1,2 GB) + bge-m3 (~1,2 GB) + overhead: ~8 GB, cabe. Um 14B Q4 (~9 GB) + KV encosta no limite e expulsa o embedding.']]}]},
 {tipo:'revelar',titulo:'Banco de perguntas dos labs anteriores',itens:[
  ['Dobrar num_ctx de 8.192 para 16.384 no qwen3:8b faz o KV…','Dobrar, ~1,2 → ~2,4 GB','Linear no número de tokens.'],
  ['Onde fica o Micrometer?','Em adapters, atrás de portas como MetricasRag','Use cases em Java puro.'],
  ['O que não deve aparecer em log?','Texto da pergunta do usuário','O projeto loga só o tamanho.'],
  ['Por que o juiz diferente do chat?','Reduzir autopreferência','Calibrar com rótulos humanos.']].map(r=>({q:r[0],partes:[['Resposta.',r[1]],['Por quê.',r[2],'mid']]}))},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Span','Etapa de um trace com início e duração.'],['p95','Valor abaixo do qual estão 95% das medições.'],['SLO','Meta de nível de serviço.'],['Cache semântico','Reuso de respostas por similaridade.'],['Cache de prompt','Reuso do processamento de um prefixo.'],['Cardinalidade','Combinações distintas de tags de uma métrica.'],['GGUF','Formato de modelos quantizados do llama.cpp.'],['Q4_K_M','~4,8 bits por peso, por blocos.'],['KV cache','Chaves e valores da atenção dos tokens anteriores.'],['num_ctx / num_predict','Contexto reservado / limite de tokens gerados.'],['Cold start','Primeira chamada, com carga dos pesos.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.micrometer.io/micrometer/reference/">Micrometer</a>','<a href="https://opentelemetry.io/docs/specs/semconv/gen-ai/">OpenTelemetry — GenAI semantic conventions</a>','<a href="https://docs.spring.io/spring-boot/reference/features/logging.html#features.logging.structured">Spring Boot — Structured logging</a>','<a href="https://langfuse.com/docs">Langfuse</a>','<a href="https://docs.claude.com/en/docs/build-with-claude/prompt-caching">Anthropic — Prompt caching</a>','<a href="https://docs.ollama.com/api/chat">Ollama — API</a>','<a href="https://github.com/ggml-org/llama.cpp">llama.cpp</a>','<a href="https://docs.spring.io/spring-ai/reference/api/chat/ollama-chat.html">Spring AI — Ollama Chat</a>','<a href="https://github.com/QwenLM/Qwen3">Qwen3</a>']}]
};

/* ---------- extras do lab livre ---------- */
window.TEMA.labExtra=function(box,{P,palco,el,H}){
 const wf=el('div',{class:'stack'}),vr=el('div',{class:'stack'});
 function drawWf(){const r=palco.s.ult;if(!r||!palco.cfg.tracing){wf.replaceChildren(H('p','muted',palco.cfg.tracing?'Aguardando a primeira resposta.':'Tracing desligado: sem cascata.'));return}
  const tot=r.spans.reduce((a,x)=>a+x[1],0)||1;let t0=0;
  wf.replaceChildren(...r.spans.map(([n,d])=>{const e=el('div',{style:'display:grid;grid-template-columns:minmax(0,9rem) 1fr 3.5rem;gap:8px;align-items:center;font-size:13px'},el('span',null,n),
   el('div',{style:'position:relative;height:14px;background:var(--s2);border-radius:3px'},el('i',{style:`position:absolute;left:${t0/tot*100}%;width:${Math.max(.8,d/tot*100)}%;top:0;bottom:0;background:${/cold/.test(n)?'var(--red)':/cache/.test(n)?'var(--mid)':'var(--blue)'};border-radius:3px`})),el('span',{style:'text-align:right'},d.toFixed(1)+' s'));t0+=d;return e}),
   H('p','muted',`via ${r.via} · total ${r.lat.toFixed(1)} s · ${r.ok?'certa':'errada'}${r.trunc?' (contexto estourado)':''} · custo US$ ${r.custo.toFixed(4)}`))}
 function drawV(){const v=vram(palco.cfg),W=100/Math.max(v.tot,8);
  vr.replaceChildren(el('div',{style:'display:flex;height:26px;border-radius:4px;overflow:hidden;background:var(--s2);position:relative'},el('i',{style:`width:${v.w*W}%;background:var(--blue)`}),el('i',{style:`width:${v.kv*W}%;background:var(--mid)`}),el('i',{style:`width:${v.ov*W}%;background:var(--mute)`}),el('span',{style:`position:absolute;left:${8*W}%;top:-3px;bottom:-3px;border-left:2px dashed var(--red)`})),
   H('p',null,`Pesos <b>${v.w.toFixed(1)} GB</b> (azul) + KV <b>${v.kv.toFixed(2)} GB</b> (violeta) + overhead 0,5 = <b>${v.tot.toFixed(1)} GB</b> · ${Math.round(v.cpu*100)}% na CPU · ~${Math.round(v.tps)} tok/s · ${(OUT/v.tps).toFixed(1)} s para ${OUT} tokens`),
   H('div','callout'+(v.cpu>0?' warn':''),v.cpu>0?`Não cabe: ${Math.round(v.cpu*100)}% dos pesos rodam na CPU, com RAM a ~60 GB/s. Foi o que aconteceu com o qwen3:14b no projeto (17,4 s de mediana).`:`Cabe na GPU. Sobram ${(8-v.tot).toFixed(1)} GB para mais contexto ou um segundo modelo (embedding).`))}
 const tk=setInterval(()=>{if(!box.isConnected){clearInterval(tk);return}drawWf();drawV()},700);
 box.append(H('h3',null,'Trace da última pergunta'),H('p','muted','Durações de referência das medições do projeto; tokens estimados. Vermelho = cold start.'),wf,
  H('h3',null,'Calculadora de VRAM (configuração atual, GPU de 8 GB)'),H('p','muted','Pesos = parâmetros × bits ÷ 8; KV = 2 × camadas × cabeças KV × 128 × 2 bytes × tokens; velocidade ≈ largura de banda ÷ bytes lidos por token. Ordem de grandeza.'),vr);
 /* cache semântico: pares */
 const pairs=[['Qual o prazo máximo do consignado INSS?','Quantas parcelas no máximo no consignado do INSS?',.94,true],['Qual a margem do RGPS?','Qual a margem do BPC?',.93,false],['O que é portabilidade?','Como funciona a portabilidade do consignado?',.91,true],['Qual o teto de juros?','Qual o teto de juros do cartão consignado?',.90,false],['Auxílio por incapacidade pode consignar?','Benefício 031 pode ter consignado?',.86,true],['Qual a taxa do Banco X hoje?','Qual a taxa do Banco X hoje?',1,false],['Preciso de procurador para contratar?','Procurador pode contratar consignado?',.88,true],['Quanto tempo de bloqueio após a concessão?','Quando o benefício é liberado para consignado?',.84,true],['Qual a margem em junho de 2026?','Qual a margem hoje?',.95,false],['O que é RMC?','O que é cartão consignado?',.82,false]];
 let thr=.9,ctx=false;const cres=el('div',{class:'stack'});
 function cdraw(){const rows=pairs.map(([a,b,s,same])=>{const tempo=a.includes('hoje')&&a.includes('taxa');const hit=s>=thr&&!(ctx&&(tempo||!same&&/(RGPS|BPC|junho|hoje|cartão)/.test(a+b)));return {a,b,s,same,hit,tempo}});
  const hits=rows.filter(r=>r.hit),wrong=hits.filter(r=>!r.same||r.tempo);
  cres.replaceChildren(H('p',null,`<b>${hits.length}/10</b> do cache · <b>${wrong.length}</b> hit(s) errado(s) · ~${Math.round(hits.length*8.5)} s economizados (≈ 8,5 s cada)`),
   ...rows.map(r=>el('div',{class:'row'},el('span',{class:'chip '+(r.hit?(r.same&&!r.tempo?'ok':'fail'):'')},r.hit?(r.same&&!r.tempo?'HIT':'HIT ERRADO'):'MISS'),H('span',null,`“${r.b}” <span class="muted">≈ “${r.a}” · ${r.s.toFixed(2)}${r.tempo?' · tempo real':''}${r.same?'':' · resposta diferente'}</span>`))));
  P.send('gw','cache',wrong.length?'fail':'ok')}
 const ti=el('input',{type:'range',min:.8,max:1,step:.01,'aria-label':'Limiar',on:{input:e=>{thr=+e.target.value;to.textContent=thr.toFixed(2);cdraw()}}});ti.value=.9;const to=el('b',null,'0.90');
 box.append(H('h3',null,'Cache semântico: pares de perguntas'),H('p','muted','Similaridades ilustrativas; “resposta diferente” mostra quando reaproveitar seria erro.'),el('label',{class:'stack',style:'gap:2px'},el('span',null,'Limiar: ',to),ti),
  el('button',{class:'seg',on:{click:e=>{ctx=!ctx;e.currentTarget.classList.toggle('on',ctx);e.currentTarget.textContent='Chave com contexto: '+(ctx?'sim':'não');cdraw()}}},'Chave com contexto: não'),cres);drawWf();drawV();cdraw()};
})();
