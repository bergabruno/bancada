/* Tema: LangChain4j na prática — AI Services, memória, @Tool, record e RAG em Java. O motor não muda.
 Nomes de API conferidos compilando e rodando exemplos contra LangChain4j 1.24.1 (dez/2026) com um ChatModel falso
 que imprime o que recebe. Tokens do palco são ilustrativos. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const LIM=[1,2,3,5,10,100];
const SC={troca:.82,frete:.55}; /* similaridade ilustrativa dos 2 trechos para a pergunta de troca */
const TURNO=['','Cadê o pedido 123?','E quando chega?','Posso trocar se vier errado?','Abra um chamado'];
const HN=16;
const ult=(P,n)=>{const h=P.s.hist||[];return h.length>=n?h.slice(-n):null};
const limpo=(P,n)=>{const h=ult(P,n);return h&&h.every(x=>x.r!=='fail'&&x.r!=='leak')?h:null};
const okT=(h,t)=>h.filter(x=>x.turn===t&&x.r==='ok').length;
const trechos=c=>!c.rag?0:(c.minScore<=SC.frete+1e-9?2:c.minScore<=SC.troca+1e-9?1:0);

/* ---------- simulação ----------
 Duas conversas fictícias intercaladas (clientes A e B), 4 turnos cada: A1 B1 A2 B2 A3 B3 A4 B4.
 T1 e T2 precisam da tool statusPedido; T2 depende do número do pedido dito em T1 (memória);
 T3 precisa da política de troca (RAG); T4 precisa de um record Chamado (no B4 o modelo omite "prioridade").
 A memória imita MessageWindowChatMemory (verificado na 1.24.1): a SystemMessage fica e conta na janela;
 mensagens de tool (pedido + resultado) também ocupam a janela. */
function turno(P){const c=P.cfg,s=P.s;const pos=s.seq%8;if(pos===0){s.mem={};s.conv++}s.seq++;
 const cli=pos%2?'B':'A',t=Math.floor(pos/2)+1;
 const key=c.porCliente?cli:'todos';let mem=c.janela>0?(s.mem[key]||(s.mem[key]=[])):null;
 if(mem)mem.push({cli,k:'u',t});
 let win=[];if(mem){const keep=Math.max(0,c.janela-1);win=keep?mem.slice(-keep):[];mem.splice(0,mem.length-keep)}
 const leak=win.some(m=>m.cli!==cli);
 const ch=t===3?trechos(c):0,fmt=t===4&&c.record;
 let r='ok',why='',calls=1;
 const usaTool=t<=2;
 if(leak){r='leak';why=`a janela tinha mensagens do cliente ${cli==='A'?'B':'A'}: resposta misturou pedidos`}
 if(usaTool){
  if(!c.tools){if(r==='ok'){r='fail';why='sem @Tool, o modelo “respondeu” um status que ninguém consultou'}}
  else if(c.falhaTool){calls=LIM[c.maxIdas]+1;if(r==='ok'){r='mid';why=`API de pedidos fora; o modelo insistiu até o limite: ${calls} chamadas e exceção`}}
  else{calls=2;if(t===2&&r==='ok'&&!win.some(m=>m.cli===cli&&m.k==='u'&&m.t===1)){r='fail';why=`a janela de ${c.janela||0} mensagens já não tinha o número do pedido: resposta genérica`}
   if(r==='ok')why=t===1?'consultou statusPedido e respondeu':'lembrou o pedido 123 e consultou de novo'}}
 if(t===3&&r==='ok'){if(!c.rag){r='fail';why='sem retriever: prazo de troca inventado'}else if(!ch){r='fail';why=`minScore ${(+c.minScore).toFixed(2)} acima de ${SC.troca}: nenhum trecho entrou no prompt`}else why=ch===2?'2 trechos no prompt (um irrelevante): certo, porém mais tokens':'trecho da política de troca no prompt'}
 if(t===4&&r==='ok'){const omite=cli==='B';
  if(!c.record){r='mid';why='String + parse manual: “Claro! Aqui está:” antes do JSON quebrou o Jackson'}
  else if(omite&&!c.valida){r='fail';why='JSON sem "prioridade" virou Chamado com prioridade 0, sem erro'}
  else if(omite){r='mid';why='construtor compacto rejeitou prioridade 0: OutputParsingException'}
  else why='JSON extraído do texto e convertido em Chamado'}
 /* memória registra o que aconteceu */
 if(mem&&r!=='mid'){if(usaTool&&c.tools&&!c.falhaTool)mem.push({cli,k:'tc',t},{cli,k:'tr',t});mem.push({cli,k:'a',t});const keep=Math.max(0,c.janela-1);if(mem.length>keep)mem.splice(0,mem.length-keep)}
 /* tokens de entrada (ilustrativo) */
 const base=30+20+25*win.length+(c.tools?50:0)+60*ch+(fmt?40:0);let tok=0;for(let i=0;i<calls;i++)tok+=base+50*i;
 s.last={cli,t,r,why,calls,tok,win:win.length+1,ch};
 const h={r,turn:t,cli,calls,tok};
 anima(P,h,usaTool&&c.tools,ch,()=>{s.hist.push(h);if(s.hist.length>40)s.hist.shift();
  P.count(r==='ok'?'ok':r==='mid'?'explicito':r==='leak'?'vazou':'silencio');P.count('req');
  P.win('resp',r==='ok'?'ok':r==='mid'?'mid':'fail');P.log('turno',{cli,t,r,calls})})}

function anima(P,h,tool,ch,done){const c=P.cfg,k=h.r==='ok'?'ok':h.r==='mid'?'mid':'fail';
 const seq=[];seq.push(['app','svc','ok']);if(c.janela>0)seq.push(['svc','mem',h.r==='leak'?'fail':'ok'],['mem','svc','ok']);
 if(h.turn===3&&c.rag)seq.push(['svc','rag','ok'],['rag','store',ch?'ok':'mid'],['store','rag',ch?'ok':'blocked'],['rag','svc',ch?'ok':'blocked']);
 seq.push(['svc','prompt','ok'],['prompt','llm','ok']);
 if(tool){const voltas=Math.min(h.calls-1,3);for(let i=0;i<voltas;i++)seq.push(['llm','tool',c.falhaTool?'mid':'ok',1],['tool','llm',c.falhaTool?'fail':'ok',1])}
 if(h.turn===4){seq.push(['llm','parse',c.record?'ok':'mid']);seq.push(['parse','dom',h.r==='mid'?'blocked':k])}
 else seq.push(['llm','parse',k],['parse','dom',k]);
 const go=i=>{if(i>=seq.length){if(h.r==='mid')P.flash(h.turn===4?'parse':'llm','mid');if(h.r==='fail'||h.r==='leak')P.flash('dom','alert');done();return}
  const [a,b,t,ring]=seq[i];P.send(a,b,t,()=>go(i+1),ring?{ring:true}:undefined)};go(0)}

const palco={
 nodes:[
  {id:'app',label:'Controller',x:.1,y:.16},{id:'svc',label:'AI Service',x:.36,y:.16},{id:'prompt',label:'Prompt',x:.62,y:.16},{id:'llm',label:'ChatModel',x:.88,y:.16},
  {id:'mem',label:'Memória',x:.1,y:.5},{id:'rag',label:'Retriever',x:.36,y:.5},{id:'tool',label:'@Tool',x:.62,y:.5},{id:'parse',label:'Parser',x:.88,y:.5},
  {id:'store',label:'Embeddings',x:.36,y:.84},{id:'dom',label:'Resposta',x:.88,y:.84}],
 edges:[{from:'app',to:'svc'},{from:'svc',to:'mem',show:c=>c.janela>0},{from:'svc',to:'rag',show:c=>c.rag},{from:'rag',to:'store',show:c=>c.rag},
  {from:'svc',to:'prompt'},{from:'prompt',to:'llm'},{from:'llm',to:'tool',dash:true,show:c=>c.tools},{from:'llm',to:'parse'},{from:'parse',to:'dom'}],
 defaults:{ritmo:2,janela:10,porCliente:true,tools:true,falhaTool:false,maxIdas:5,rag:true,minScore:.6,record:true,valida:true},
 controls:[
  {type:'range',key:'ritmo',label:'Mensagens por segundo',min:0,max:4,step:.5},
  {type:'range',key:'janela',label:'Janela da memória (mensagens)',min:0,max:20,step:2,fmt:v=>+v?v+' msgs':'sem memória'},
  {type:'toggle',key:'porCliente',label:'Memória',onTxt:'uma por cliente (@MemoryId)',offTxt:'uma só, compartilhada'},
  {type:'toggle',key:'tools',label:'@Tool statusPedido registrada'},
  {type:'toggle',key:'falhaTool',label:'API de pedidos',onTxt:'fora do ar',offTxt:'no ar'},
  {type:'range',key:'maxIdas',label:'maxToolCallingRoundTrips',min:0,max:5,fmt:v=>String(LIM[v])},
  {type:'toggle',key:'rag',label:'contentRetriever (RAG)'},
  {type:'range',key:'minScore',label:'minScore do retriever',min:0,max:.95,step:.05,fmt:v=>(+v).toFixed(2)},
  {type:'toggle',key:'record',label:'Retorno do método',onTxt:'record Chamado',offTxt:'String + parse manual'},
  {type:'toggle',key:'valida',label:'Validação no construtor compacto'}],
 presets:[
  {label:'Tudo no lugar',cfg:{}},
  {label:'Sem @Tool',cfg:{tools:false}},
  {label:'Janela curta',cfg:{janela:4}},
  {label:'Memória compartilhada',cfg:{porCliente:false}},
  {label:'Record sem validação',cfg:{valida:false}},
  {label:'minScore alto',cfg:{minScore:.9}},
  {label:'API fora, limite padrão',cfg:{falhaTool:true}}],
 counters:[
  {key:'ok',label:'Certas'},
  {key:'silencio',label:'Erradas em silêncio',tone:'fail'},
  {key:'vazou',label:'Contexto vazado',tone:'fail'},
  {key:'explicito',label:'Erro explícito',tone:'mid'},
  {key:'chC',label:'Máx. chamadas/msg',get:P=>{const h=(P.s.hist||[]).slice(-HN);return h.length?String(Math.max(...h.map(x=>x.calls))):'—'},dep:['req']},
  {key:'tkC',label:'Tokens/msg (ilustr.)',get:P=>{const h=(P.s.hist||[]).slice(-HN);return h.length?String(Math.round(h.reduce((a,x)=>a+x.tok,0)/h.length)):'—'},dep:['req']}],
 windows:[{key:'resp',label:'Últimas mensagens',size:12}],
 legend:[['ok','resposta certa'],['mid','erro explícito (exceção, limite)'],['fail','errada em silêncio ou contexto vazado'],['mute','peça desligada']],
 configNome:'Atendente.java (simulação)',
 init(){return {seq:0,conv:0,mem:{},hist:[],last:null}},
 tick(P){const c=P.cfg;if(c.ritmo>0)P.every('m',1/c.ritmo,()=>turno(P))},
 paint(P){const c=P.cfg,s=P.s,l=s.last;
  P.node('app',{st:'on',sub:l?`${l.cli}${l.t}: turno ${l.t}`:'clientes A e B'});
  P.node('svc',{st:'on',sub:'interface'});
  P.node('mem',{st:c.janela?(c.porCliente?'on':'mid'):'off',sub:c.janela?(c.porCliente?c.janela+' por cliente':c.janela+' p/ todos'):'sem memória'});
  P.node('rag',{st:c.rag?'on':'off',sub:c.rag?'minScore '+(+c.minScore).toFixed(2):'desligado'});
  P.node('store',{st:c.rag?'on':'off',sub:c.rag?trechos(c)+' de 2 trechos':'—'});
  P.node('tool',{st:!c.tools?'off':c.falhaTool?'alert':'on',sub:!c.tools?'não registrada':c.falhaTool?'API fora':'statusPedido'});
  P.node('prompt',{st:'on',sub:l?'~'+l.tok+' tok':'montado'});
  P.node('llm',{st:l&&l.calls>4?'alert':'on',sub:l?l.calls+' chamada'+(l.calls>1?'s':''):'API do modelo'});
  P.node('parse',{st:c.record?'on':'mid',sub:c.record?'p/ record':'String'});
  P.node('dom',{st:(P.c.silencio||P.c.vazou)?'alert':'on',sub:c.valida?'valida no ctor':'sem validação'})},
 configText(c){const mid=c.janela>0&&c.porCliente?'@MemoryId String cliente, ':'';return [
  '// simulação didática; nomes conferidos na LangChain4j 1.24.1',
  'interface Atendente {',
  '  @SystemMessage("Você atende a Livraria Fictícia.")',
  '  String responder('+mid+'@UserMessage String texto);',
  '  '+(c.record?'Chamado':'String ')+' abrirChamado('+mid+'@UserMessage String texto);',
  '}',
  'record Chamado(String categoria, int prioridade, String resumo) {',
  c.valida?'  Chamado { if (prioridade < 1 || prioridade > 3) throw new IllegalArgumentException(); }':'  // sem construtor compacto: campo ausente vira 0',
  '}',
  'Atendente at = AiServices.builder(Atendente.class)',
  '    .chatModel(model)',
  c.janela===0?'    // sem memória: cada mensagem chega sozinha':c.porCliente?'    .chatMemoryProvider(id -> MessageWindowChatMemory.withMaxMessages('+c.janela+'))':'    .chatMemory(MessageWindowChatMemory.withMaxMessages('+c.janela+'))  // uma para todos',
  c.tools?'    .tools(new Pedidos())':'    // sem .tools(...)',
  '    .maxToolCallingRoundTrips('+LIM[c.maxIdas]+')',
  c.rag?'    .contentRetriever(EmbeddingStoreContentRetriever.builder()\n        .embeddingStore(store).embeddingModel(emb)\n        .maxResults(2).minScore('+(+c.minScore).toFixed(2)+').build())':'    // sem .contentRetriever(...)',
  '    .build();',
  '// ambiente simulado: API de pedidos '+(c.falhaTool?'FORA DO AR':'no ar')].join('\n')},
 leitura(P){const c=P.cfg,l=P.s.last,t=[];
  if(l)t.push(`Última: <b>${l.cli}${l.t}</b> (“${TURNO[l.t]}”): <b>${l.r==='ok'?'certa':l.r==='mid'?'erro explícito':l.r==='leak'?'contexto vazado':'errada em silêncio'}</b>, ${l.why}. ${l.calls} chamada(s) ao modelo, ${l.win} mensagem(ns) no prompt.`);
  if(P.c.silencio)t.push(`<b>${P.c.silencio}</b> resposta(s) errada(s) sem nenhuma exceção: o pior tipo.`);
  if(P.c.vazou)t.push(`<b>${P.c.vazou}</b> com mensagens de outro cliente no prompt.`);
  if(c.falhaTool)t.push(`Com a API fora, cada pergunta de pedido custa até <b>${LIM[c.maxIdas]+1}</b> chamadas ao modelo antes da exceção.`);
  if(!t.length)t.push('Aguardando mensagens.');return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const PECAS=[
 ['ChatModel','Interface que representa um modelo de chat de um provedor.','Implementações por provedor (ex.: AnthropicChatModel, no módulo langchain4j-anthropic). Métodos verificados na 1.24.1: <code>chat(String)</code> devolve String; <code>chat(ChatMessage...)</code> devolve ChatResponse; <code>chat(ChatRequest)</code> é a forma completa. Versões anteriores à 1.0 usavam outro nome para esta interface.','A tomada onde qualquer modelo se pluga.'],
 ['Mensagens','SystemMessage, UserMessage, AiMessage e ToolExecutionResultMessage (pacote dev.langchain4j.data.message).','É a conversa como lista. O AI Service monta essa lista para você; na API de baixo nível, você monta.','As falas de um roteiro, cada uma com o personagem.'],
 ['ChatMemory','Guarda as mensagens de uma conversa e decide o que sai.','MessageWindowChatMemory mantém as N mais recentes; a SystemMessage é preservada e conta na janela (verificado). Mensagens de tool também ocupam espaço. TokenWindowChatMemory corta por tokens. Persistência: ChatMemoryStore.','Uma mesa onde só cabem N papéis: o mais antigo cai.'],
 ['AI Service','Uma interface Java sua, anotada, que AiServices transforma num objeto que chama o LLM.','<code>AiServices.builder(Atendente.class).chatModel(m)...build()</code>. @SystemMessage, @UserMessage, @V (variável de template), @MemoryId (qual conversa). Com @MemoryId é obrigatório configurar chatMemoryProvider; sem ele, a 1.24.1 falha com “In order to use @MemoryId, please configure the ChatMemoryProvider”.','Um Feign/Retrofit para LLM: você declara, ele implementa.'],
 ['@Tool','Método Java que o modelo pode pedir para executar.','O framework gera a especificação a partir da assinatura, executa o método quando o modelo pede e devolve o resultado ao modelo: cada ida e volta é mais uma chamada. @P descreve o parâmetro. Sem compilar com <code>-parameters</code>, o nome do parâmetro vira arg0 (verificado).','O estagiário que pode ligar para o depósito, mas só quando você deixa.'],
 ['Saída em record','O método do AI Service devolve um tipo Java, e o framework converte a resposta.','Na 1.24.1, se o ChatModel não declara suporte a JSON Schema, o framework anexa à mensagem do usuário um texto em inglês (“You must answer strictly in the following JSON format…”); se declara, envia um ResponseFormat com o schema. Campo ausente no JSON vira o valor padrão do tipo (0 para int), sem erro (verificado).','Um formulário que aceita campo em branco e preenche com zero.'],
 ['RAG com ContentRetriever','EmbeddingStoreContentRetriever busca trechos num EmbeddingStore e o AI Service os injeta no prompt.','maxResults e minScore controlam o que entra. Na 1.24.1, o padrão anexa os trechos à mensagem do usuário depois de “Answer using the following information:” (verificado). O pipeline de RAG (chunking, avaliação) é assunto do lab RAG.','Colar a página do manual no fim da pergunta.']];

window.TEMA={
id:'ia-langchain4j',titulo:'LangChain4j na prática: o que o framework resolve e o que ele esconde',curto:'LangChain4j',alvo:4,
premissa:'Nível assumido: dev Java/Spring que já chamou um LLM por API. Pré-requisitos: labs RAG, MCP e tool calling e Saída estruturada. Nomes de classe e comportamentos marcados como verificados foram conferidos em dez/2026 compilando e rodando exemplos contra LangChain4j 1.24.1 com um ChatModel falso que imprime o que recebe; a API mudou de nome entre versões, então confira a sua. Cenário fictício (Livraria Fictícia); tokens do palco são ilustrativos.',
palco,
inicio:{titulo:'Uma interface Java que vira cliente de LLM',
 lead:'LangChain4j pega uma interface anotada e devolve um objeto que monta o prompt, guarda a memória da conversa, executa seus métodos @Tool, busca trechos num embedding store e converte a resposta num record. Isso tira muito encanamento do seu código. O preço é que parte do prompt, chamadas extras e alguns defaults ficam fora da sua vista, e você precisa saber quais são.',
 pontos:[['Pré-requisitos','Os labs <b>RAG</b> (retrieval, chunking), <b>MCP e tool calling</b> (o laço de tools) e <b>Saída estruturada</b> (schema, validação). Aqui o foco é como um framework Java amarra essas peças e onde isso morde.'],
  ['O que resolve','Montar a lista de mensagens, manter janela de memória por usuário, gerar a especificação de tools a partir de métodos, executar o laço de tool calling, injetar contexto de RAG e mapear JSON para record. Trocar de provedor vira trocar a implementação de ChatModel.'],
  ['O que esconde (verificado na 1.24.1)','Texto em inglês anexado à mensagem do usuário para pedir JSON e para colar trechos de RAG; uma chamada extra ao modelo por ida e volta de tool, com limite padrão de 100 idas e voltas; campo ausente virando 0 no record; memória compartilhada se você usar chatMemory em vez de chatMemoryProvider.'],
  ['Quando não usar','Uma chamada, um prompt, sem tool nem memória: o SDK oficial do provedor é mais transparente, tem menos dependências e expõe tudo que a API oferece. O framework paga quando você usa três ou mais peças juntas.'],
  ['O palco','Dois clientes fictícios conversam ao mesmo tempo com o atendente da Livraria Fictícia: pedido (tool), continuação (memória), troca (RAG) e chamado (record). Cada controle liga, desliga ou ajusta uma peça.']]},
labIntro:'Mexa nos controles: o Atendente.java ao lado muda junto. Abaixo, a bancada mostra a lista de mensagens que o AI Service enviaria ao modelo para cada turno, com o texto que o framework acrescenta.',

context:[
 {titulo:'Tudo no lugar',cfg:{},texto:'Cada cliente tem sua memória, a tool consulta o pedido, o retriever traz a política de troca e o chamado vira record validado. Repare: mensagens de pedido custam 2 chamadas ao modelo (pedido de tool + resposta final).',olhe:'o token indo e voltando entre ChatModel e @Tool, e o contador “Máx. chamadas/msg”.',foco:['svc','tool','llm']},
 {titulo:'Sem @Tool',cfg:{tools:false},texto:'Sem a tool registrada, o modelo não tem como consultar o pedido e mesmo assim responde algo plausível. Nenhuma exceção: só uma resposta errada.',olhe:'“Erradas em silêncio” subindo nos turnos 1 e 2.',foco:['tool','dom']},
 {titulo:'Janela curta',cfg:{janela:4},texto:'Com 4 mensagens de janela, a SystemMessage ocupa uma vaga e a ida e volta da tool ocupa mais duas. No “E quando chega?”, o número do pedido já saiu da memória.',olhe:'erros silenciosos só no turno 2.',foco:['mem']},
 {titulo:'Memória compartilhada',cfg:{porCliente:false},texto:'Um AI Service é um bean singleton. Com .chatMemory(...) em vez de .chatMemoryProvider(...), todos os clientes escrevem na mesma conversa: o cliente B vê o pedido do cliente A.',olhe:'“Contexto vazado” e o nó Memória em violeta.',foco:['mem','app']},
 {titulo:'Record sem validação',cfg:{valida:false},texto:'No chamado do cliente B, o modelo omite “prioridade”. O framework converte assim mesmo e o int vira 0. Nada quebra; o dado está errado.',olhe:'erro silencioso no turno 4 do cliente B.',foco:['parse','dom']},
 {titulo:'API fora, limite padrão',cfg:{falhaTool:true},texto:'A API de pedidos caiu e, no pior caso, o modelo insiste em chamar a tool. Com o limite padrão de 100 idas e voltas, cada pergunta vira 101 chamadas ao modelo antes da exceção.',olhe:'“Máx. chamadas/msg” e os tokens por mensagem.',foco:['llm','tool']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>LangChain4j é uma biblioteca Java para integrar LLMs: abstrações de modelo (chat e embeddings), mensagens, memória, tools, RAG e os <b>AI Services</b>, que transformam uma interface anotada em cliente do LLM. Há integrações com vários provedores e embedding stores, e starters para Spring Boot.</p><p class="muted">Este lab não ensina RAG nem tool calling do zero (veja os labs vizinhos); ensina o que o framework faz com essas peças e como auditar isso.</p>'],
  ['Como os fatos foram conferidos','<p>Projeto Maven com <code>dev.langchain4j:langchain4j:1.24.1</code> e <code>langchain4j-anthropic:1.24.1</code>; um ChatModel falso implementando <code>doChat(ChatRequest)</code> imprimiu as mensagens recebidas. Todo trecho de código dos Passos compilou. Os starters Spring Boot estavam publicados como <code>1.24.1-beta34</code> nessa data.</p><p class="muted">Nomes mudam entre versões (a interface de chat tinha outro nome antes da 1.0). Antes de copiar, confira na documentação da sua versão.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Início e Contexto: as seis cenas.</li><li>Passos: do SDK ao AI Service.</li><li>Lab: bancada do prompt escondido.</li><li>Cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'As peças',itens:PECAS.map(c=>[c[0],`<p><b>O que é.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['SDK oficial do provedor, sem framework','Uma ou poucas chamadas; precisa de recurso novo da API no dia em que sai; quer ver cada byte do request','Vai reimplementar memória por usuário, laço de tools, RAG e conversão em vários serviços','Transparência total e menos dependências; você escreve e testa o encanamento'],
   ['LangChain4j, API de baixo nível (ChatModel + mensagens)','Quer trocar de provedor ou usar o embedding store do framework, mas controlar a lista de mensagens','Só um provedor e nenhuma outra peça do framework','Portabilidade de provedor; o prompt continua seu; recursos específicos do provedor podem ficar atrás da abstração'],
   ['LangChain4j AI Services','Memória por usuário + tools + RAG + saída tipada no mesmo fluxo','Fluxo de um passo, ou quando a equipe não vai ler o prompt gerado nem fixar a versão','Muito menos código; prompt parcialmente escondido, chamadas extras e defaults a auditar a cada upgrade'],
   ['Outro framework do ecossistema (ex.: Spring AI)','O time já padronizou nele; integração com o resto da stack pesa mais','Misturar dois frameworks de LLM no mesmo serviço','Mesma classe de trade-off: abstração útil, comportamento escondido diferente para aprender']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Prompt que você não escreveu','<p>Na 1.24.1, saída em record (sem suporte a schema declarado) e RAG acrescentam texto em inglês à mensagem do usuário. Isso consome tokens, pode conflitar com suas instruções e pode mudar no próximo upgrade. <b>Detecção:</b> log do request (no starter Anthropic, a propriedade <code>log-requests</code>) ou um ChatModel falso em teste. <b>Mitigação:</b> teste que fixa o prompt enviado.</p>'],
   ['Chamadas extras escondidas','<p>Cada ida e volta de tool é mais uma chamada paga e mais latência. Com a tool falhando e um modelo insistente, o limite padrão (100 na versão testada) deixa uma mensagem custar 101 chamadas. <b>Mitigação:</b> <code>maxToolCallingRoundTrips</code> baixo, tool que devolve erro claro, timeout e métrica de chamadas por mensagem.</p>'],
   ['Memória compartilhada ou curta','<p><code>chatMemory(...)</code> num bean singleton mistura usuários (vazamento de dados). Janela pequena perde o fio da conversa, e mensagens de tool aceleram isso. <b>Mitigação:</b> <code>chatMemoryProvider</code> + <code>@MemoryId</code> com o id do usuário autenticado; janela dimensionada com tools no cálculo.</p>'],
   ['Conversão tolerante demais','<p>O parser extrai o JSON mesmo com texto em volta e preenche campo ausente com o padrão do tipo. Bom para disponibilidade, ruim para correção. <b>Mitigação:</b> validar no construtor compacto do record; a violação vira OutputParsingException, que você trata.</p>'],
   ['Upgrade de versão','<p>A API teve renomeações entre versões e os starters Spring saem com sufixo beta. <b>Mitigação:</b> fixe a versão (BOM), leia o changelog e mantenha um teste de contrato do prompt.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual abordagem preserva melhor a correção com o menor custo?',itens:[
   ['Job noturno que resume 1 texto por vez em 3 frases','SDK oficial','Uma chamada, sem memória nem tool: o framework só adiciona camadas.'],
   ['Chat de atendimento com histórico por cliente, consulta de pedido e política da loja','AI Services','Três peças juntas (memória, tool, RAG): o framework paga o seu custo.'],
   ['Precisa usar um recurso da API lançado ontem pelo provedor','SDK oficial (ou baixo nível com parâmetros customizados)','A abstração costuma chegar depois; não espere o framework.'],
   ['Extração de campos de PDF em lote, trocando de provedor por custo','Baixo nível ou AI Service sem memória, com record validado','Portabilidade e saída tipada; memória e tools seriam peso morto.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['chatMemory × chatMemoryProvider','chatMemory: uma memória para todas as chamadas do serviço. chatMemoryProvider: uma por @MemoryId.'],
  ['Janela de 10 × 10 perguntas','A janela conta mensagens: system, usuário, IA, pedido de tool e resultado de tool.'],
  ['@Tool × MCP','@Tool expõe um método Java local ao modelo; MCP é um protocolo para expor tools de outro processo (lab MCP e tool calling).'],
  ['Record tipado × resposta validada','Tipo certo não é valor certo: 0 é um int válido.'],
  ['RAG × memória','Memória é a conversa; RAG busca conhecimento externo a cada pergunta.']]}],

passosCfg:{ritmo:.5},
passos:[
 {titulo:'Do SDK ao AI Service',intro:'Os três níveis de abstração. Todo código abaixo compilou contra as versões citadas (dez/2026).',passos:[
  {t:'SDK oficial (sem framework)',d:'Anthropic Java SDK 3.17.0. Você vê e controla tudo; memória, tools e conversão ficam com você.',code:'AnthropicClient client = AnthropicOkHttpClient.fromEnv(); // lê ANTHROPIC_API_KEY\nMessageCreateParams params = MessageCreateParams.builder()\n    .model(System.getenv("MODELO"))\n    .maxTokens(512)\n    .system("Você atende a Livraria Fictícia.")\n    .addUserMessage("Qual é o prazo de troca?")\n    .build();\nMessage resposta = client.messages().create(params);',foco:['app','llm']},
  {t:'ChatModel do LangChain4j',d:'A interface de modelo. Trocar de provedor = trocar a implementação.',code:'ChatModel model = AnthropicChatModel.builder()\n    .apiKey(System.getenv("ANTHROPIC_API_KEY"))\n    .modelName(System.getenv("MODELO"))\n    .maxTokens(512)\n    .build();\nString r = model.chat("Olá");',foco:['llm'],caminho:['prompt','llm']},
  {t:'Mensagens explícitas',d:'Baixo nível: você monta a lista; o prompt é todo seu.',code:'ChatResponse resp = model.chat(\n    SystemMessage.from("Você atende a Livraria Fictícia."),\n    UserMessage.from("Qual o prazo de troca?"));\nString texto = resp.aiMessage().text();',foco:['prompt']},
  {t:'AI Service',d:'Você declara a interface; AiServices gera a implementação.',code:'interface Atendente {\n  @SystemMessage("Você atende a Livraria Fictícia. Seja breve.")\n  String responder(@MemoryId String cliente, @UserMessage String texto);\n}\n→ Atendente at = AiServices.builder(Atendente.class).chatModel(model)\n→     .chatMemoryProvider(cliente -> MessageWindowChatMemory.withMaxMessages(10))\n→     .build();',hl:'auto',foco:['svc'],caminho:['app','svc','prompt','llm']}]},
 {titulo:'Memória, tools e record',passos:[
  {t:'Memória por conversa',d:'@MemoryId escolhe a conversa. A SystemMessage fica e conta na janela.',code:'at.responder("cliente-a", "Cadê o pedido 123?");\nat.responder("cliente-a", "E quando chega?");   // vê a mensagem anterior\nat.responder("cliente-b", "E quando chega?");   // outra memória: não sabe de pedido',foco:['mem'],caminho:['svc','mem']},
  {t:'@Tool',d:'Um método Java vira tool. Compile com -parameters ou o parâmetro se chama arg0 na especificação.',code:'class Pedidos {\n  @Tool("Consulta o status de entrega de um pedido")\n  String statusPedido(@P("número do pedido, ex.: 123") String numero) {\n    return "pedido " + numero + ": enviado";\n  }\n}\n→ AiServices.builder(Atendente.class)...tools(new Pedidos()).maxToolCallingRoundTrips(3)',hl:'auto',foco:['tool','llm'],caminho:['prompt','llm','tool','llm']},
  {t:'O laço que você não vê',d:'Chamada 1: o modelo pede a tool. O framework executa statusPedido. Chamada 2: system + usuário + pedido de tool + resultado → resposta final. 2 chamadas pagas para 1 pergunta.',code:'---- chamada 1 | tools=1\n  SYSTEM, USER "Cadê o pedido 123?"\n---- chamada 2 | tools=1\n  SYSTEM, USER, AI [statusPedido {"numero":"123"}],\n  TOOL_EXECUTION_RESULT "pedido 123: enviado"',tipo:'mid',foco:['llm','tool']},
  {t:'Record com validação',d:'O método devolve um record; o construtor compacto rejeita o que o tipo aceitaria.',code:'record Chamado(String categoria, int prioridade, String resumo) {\n  Chamado {\n    if (prioridade < 1 || prioridade > 3)\n      throw new IllegalArgumentException("prioridade fora de 1..3");\n  }\n}\n@UserMessage("Abra um chamado para: {{texto}}")\nChamado abrirChamado(@MemoryId String cliente, @V("texto") String texto);',foco:['parse','dom'],caminho:['llm','parse','dom']},
  {t:'O texto que o framework acrescenta',d:'Saída capturada na 1.24.1 com um ChatModel sem suporte declarado a JSON Schema.',code:'USER: Abra um chamado para: livro chegou rasgado\nYou must answer strictly in the following JSON format: {\n"categoria": (type: string),\n"prioridade": (type: integer),\n"resumo": (type: string)\n}',foco:['prompt']}]},
 {titulo:'RAG e Spring Boot',passos:[
  {t:'Embedding store e retriever',d:'Trechos com embeddings num store; o retriever busca os mais parecidos com a pergunta.',code:'InMemoryEmbeddingStore<TextSegment> store = new InMemoryEmbeddingStore<>();\nTextSegment trecho = TextSegment.from("Trocas em até 7 dias corridos.");\nstore.add(embeddingModel.embed(trecho).content(), trecho);\nContentRetriever retriever = EmbeddingStoreContentRetriever.builder()\n    .embeddingStore(store).embeddingModel(embeddingModel)\n    .maxResults(2).minScore(0.6)\n    .build();',foco:['rag','store'],caminho:['svc','rag','store'],cfg:{rag:true}},
  {t:'Plugar no AI Service',d:'Uma linha no builder. O trecho vai colado na mensagem do usuário (saída real da 1.24.1).',code:'AiServices.builder(Atendente.class)...contentRetriever(retriever).build();\n\nUSER: como faço uma troca?\n\nAnswer using the following information:\nTrocas em até 7 dias corridos.',foco:['prompt','rag'],caminho:['store','rag','svc','prompt']},
  {t:'Spring Boot (uma passada)',d:'Starter do provedor + @AiService. Artefato e propriedades conferidos no 1.24.1-beta34; a ligação automática de beans é esboço: confira na documentação da sua versão.',code:'<!-- pom.xml -->\n<artifactId>langchain4j-anthropic-spring-boot-starter</artifactId>\n\n# application.yml\nlangchain4j.anthropic.chat-model:\n  api-key: ${ANTHROPIC_API_KEY}\n  model-name: ${MODELO}\n  log-requests: true      # veja o prompt que o framework montou\n\n// esboço\n@AiService\ninterface Atendente { ... }',foco:['svc','app']},
  {t:'Teste que fixa o prompt',d:'Um ChatModel falso (implemente doChat) captura o ChatRequest; o teste quebra se um upgrade mudar o texto enviado.',code:'class ChatModelFalso implements ChatModel {\n  final List<ChatRequest> recebidos = new ArrayList<>();\n  @Override public ChatResponse doChat(ChatRequest req) {\n    recebidos.add(req);\n    return ChatResponse.builder().aiMessage(AiMessage.from("ok")).build();\n  }\n}',foco:['llm','prompt']}]}],

cenarios:[
 Q('A @Tool statusPedido não foi registrada. O que acontece nos turnos 1 e 2?',['O framework lança exceção: tool não encontrada','O modelo responde um status plausível, sem consultar nada','O AI Service pula a pergunta'],1,'Sem tool, o modelo só tem texto. Não há exceção porque, do ponto de vista do framework, nada falhou.',{titulo:'Esqueci o .tools(...)',situacao:'Builder sem .tools(new Pedidos()).',skill:'tools',setup:{tools:false},rotulo:'sem @Tool',ate:P=>(P.c.silencio||0)>=3,tempo:12,resultado:P=>`${P.c.silencio||0} erradas em silêncio; ${P.c.ok||0} certas (turnos 3 e 4 não precisam da tool).`,erros:['Esperar uma exceção quando falta uma capacidade.','Confiar em resposta fluente como prova de consulta.']}),
 Q('Janela de 4 mensagens, tools ligadas. Qual turno sofre?',['Turno 1','Turno 2 (“E quando chega?”)','Turno 3','Nenhum: 4 mensagens bastam para 2 perguntas'],1,'Antes do turno 2 a memória tem system, usuário, pedido de tool, resultado e resposta: 5 mensagens. Com janela 4, o número do pedido sai.',{titulo:'Janela curta com tools',situacao:'Janela de 4 mensagens (MessageWindowChatMemory).',skill:'memoria',setup:{janela:4},rotulo:'janela 4',ate:P=>(P.c.silencio||0)>=2,tempo:14,resultado:P=>`${P.c.silencio||0} erradas em silêncio, todas no turno 2.`,erros:['Contar perguntas em vez de mensagens.','Esquecer que a SystemMessage e as mensagens de tool ocupam a janela.']}),
 Q('Memória configurada com .chatMemory(...) num bean singleton, dois clientes ao mesmo tempo. Resultado?',['Cada cliente tem sua memória automaticamente','O cliente B passa a ver mensagens do cliente A','Exceção por falta de @MemoryId'],1,'chatMemory é uma memória única para o serviço. Exceção só ocorre se você usar @MemoryId sem chatMemoryProvider (verificado).',{titulo:'Memória compartilhada',situacao:'Um Atendente para todos os usuários.',skill:'memoria',setup:{porCliente:false},rotulo:'compartilhada',ate:P=>(P.c.vazou||0)>=3,tempo:12,resultado:P=>`${P.c.vazou||0} respostas com contexto de outro cliente.`,erros:['Tratar vazamento de contexto como bug de qualidade, não de segurança.']}),
 Q('No chamado do cliente B o modelo omite “prioridade”. Record sem validação. O que chega ao seu código?',['OutputParsingException','Chamado com prioridade 0','Chamado com prioridade null'],1,'int não aceita null: o conversor usa o padrão do tipo. Verificado na 1.24.1.',{titulo:'Campo ausente no record',situacao:'record Chamado sem construtor compacto.',skill:'saida',setup:{valida:false},rotulo:'sem validação',ate:P=>(P.c.silencio||0)>=1,tempo:16,resultado:P=>`${P.c.silencio||0} chamado(s) com prioridade 0 aceitos; ${P.c.explicito||0} erro(s) explícito(s).`,erros:['Achar que tipagem forte garante dado válido.']}),
 Q('minScore 0,90 e o trecho certo tem similaridade 0,82 (ilustrativo). O que acontece no turno 3?',['O retriever devolve o melhor trecho mesmo abaixo do mínimo','Nenhum trecho entra e o modelo responde sem a política','Exceção de RAG vazio'],1,'minScore filtra; com zero trechos, o AI Service segue sem contexto.',{titulo:'minScore alto',situacao:'Retriever exigente demais.',skill:'rag',setup:{minScore:.9},rotulo:'minScore 0,90',ate:P=>(P.c.silencio||0)>=2,tempo:16,resultado:P=>`${P.c.silencio||0} respostas de troca sem a política; Embeddings: 0 de 2 trechos.`,erros:['Subir o minScore sem medir a distribuição de similaridade real.']}),
 Q('minScore 0,00. O que muda?',['Respostas erradas','Mesmo acerto, mais tokens: o trecho de frete entra junto','Nenhuma diferença'],1,'Com minScore baixo, maxResults manda; o trecho irrelevante custa tokens e pode distrair.',{titulo:'minScore baixo',situacao:'Sem filtro de similaridade.',skill:'rag',setup:{minScore:0},antes:{minScore:.6},rotulo:'minScore 0',tempo:10,resultado:P=>`Embeddings: ${trechos(P.cfg)} de 2 trechos; tokens/msg (ilustr.) na média: ${(()=>{const h=(P.s.hist||[]).slice(-HN);return h.length?Math.round(h.reduce((a,x)=>a+x.tok,0)/h.length):'—'})()}.`,erros:['Medir só acerto e ignorar custo por mensagem.']}),
 Q('API de pedidos fora do ar e limite padrão de idas e voltas. No pior caso (modelo insistente), quantas chamadas ao modelo por pergunta de pedido?',['1','2','101'],2,'Verificado na 1.24.1: com o limite padrão 100, a 101ª chamada dispara a exceção “exceeded 100 tool calling round trips”.',{titulo:'Tool fora do ar',situacao:'statusPedido sempre falha.',skill:'custo',setup:{falhaTool:true},rotulo:'API fora',ate:P=>(P.c.explicito||0)>=2,tempo:12,resultado:P=>`Máx. chamadas por mensagem: ${Math.max(0,...(P.s.hist||[]).slice(-HN).map(x=>x.calls))}.`,erros:['Olhar só a latência do primeiro request.','Não ter métrica de chamadas por mensagem.']})],

skills:[
 {id:'memoria',nome:'Memória de conversa por usuário',curto:'Memória',
  main:Q('Janela de 4 mensagens e tools ligadas. O “E quando chega?” acerta?',['Sim','Não: o número do pedido saiu da janela','Só se a SystemMessage for removida automaticamente'],1,'System + usuário + pedido de tool + resultado + resposta = 5 antes da nova pergunta.',{setup:{janela:4},rotulo:'janela 4',ate:P=>(P.c.silencio||0)>=1,tempo:12,resultado:P=>`${P.c.silencio||0} erradas no turno 2.`}),
  nar:Q('O que MessageWindowChatMemory conta?',['Perguntas do usuário','Mensagens de qualquer tipo, incluindo system e tool','Tokens'],1,'Por tokens é TokenWindowChatMemory.'),
  devil:Q('Então é só usar janela 1000 e acabou o problema, certo?',['Certo','Não: cada mensagem guardada vai em toda chamada; custo e latência crescem e o limite de contexto chega','Certo, desde que a janela seja por tokens'],1,'Janela é trade-off entre fio da conversa e custo por chamada; resumir ou persistir é outra opção.'),
  explica:'Memória é por <b>@MemoryId</b> com <code>chatMemoryProvider</code>; <code>chatMemory</code> é uma só para o serviço inteiro. MessageWindowChatMemory guarda as N mensagens mais recentes; a SystemMessage é preservada e conta na janela; mensagens de tool também contam. Use o id do usuário autenticado, não um valor vindo do cliente.',
  reteste:Q('@MemoryId no método, builder com .chatMemory(...). O que a 1.24.1 faz?',['Funciona com memória compartilhada','Falha pedindo um ChatMemoryProvider','Ignora o @MemoryId'],1,'Mensagem real: “In order to use @MemoryId, please configure the ChatMemoryProvider”.'),
  tarefa:{texto:'Com <b>janela 4</b> e <b>memória compartilhada</b>, chegue a <b>16 mensagens seguidas</b> sem nenhuma errada em silêncio e sem contexto vazado, com o “E quando chega?” acertando.',setup:{janela:4,porCliente:false},restricao:c=>c.tools,check:P=>{const h=limpo(P,HN);return !!h&&okT(h,2)>=2},dica:'Dois problemas diferentes: de quem é a memória, e quantas mensagens um turno com tool ocupa.',ok:'Cada cliente com sua conversa e janela que comporta system + turno com tool + nova pergunta.'}},
 {id:'tools',nome:'@Tool e o laço de tool calling',curto:'Tools',
  main:Q('Sem @Tool registrada, a pergunta “Cadê o pedido 123?” gera…',['Exceção','Resposta inventada sem erro','Pergunta repetida'],1,'Nada falha tecnicamente.',{setup:{tools:false},rotulo:'sem @Tool',ate:P=>(P.c.silencio||0)>=1,tempo:10,resultado:P=>`${P.c.silencio||0} erradas em silêncio.`}),
  nar:Q('Quem executa o método @Tool?',['O provedor do LLM','O AI Service, no seu processo, quando o modelo pede','O embedding store'],1,'O modelo só devolve o pedido (nome + argumentos).'),
  devil:Q('Então ligar mais tools é sempre melhor: o modelo escolhe. Certo?',['Certo','Não: cada tool entra na especificação de toda chamada (tokens) e amplia o que o modelo pode fazer (superfície de risco)','Certo, se todas forem somente leitura'],1,'Exponha o mínimo necessário, com nomes e descrições claras.'),
  explica:'O framework gera a especificação a partir da assinatura (use <code>@P</code> para descrever e compile com <code>-parameters</code>), envia ao modelo, executa o método pedido e manda o resultado de volta: cada ida e volta é uma chamada a mais. Sem a tool, o modelo responde com o que tem.',
  reteste:Q('Uma pergunta que usa uma tool custa quantas chamadas ao modelo no caso feliz?',['1','2','3'],1,'Pedido de tool + resposta final.'),
  tarefa:{texto:'Faça <b>16 mensagens seguidas</b> sem erro silencioso, com as perguntas de pedido (turno 1) <b>certas</b>.',setup:{tools:false},check:P=>{const h=limpo(P,HN);return !!h&&okT(h,1)>=2},dica:'O modelo precisa de um jeito de consultar, não de mais instrução.',ok:'Status vem do sistema de pedidos, não da imaginação do modelo.'}},
 {id:'saida',nome:'Saída em record e validação',curto:'Record',
  main:Q('Record sem validação; o modelo omite “prioridade” (int). Resultado?',['OutputParsingException','Chamado com prioridade 0','Chamado com prioridade null'],1,'Padrão do tipo: int não aceita null.',{setup:{valida:false},rotulo:'sem validação',ate:P=>(P.c.silencio||0)>=1,tempo:16,resultado:P=>`${P.c.silencio||0} chamado(s) com prioridade 0.`}),
  nar:Q('Onde garantir que prioridade está em 1..3?',['No prompt','No construtor compacto do record','No controller, depois de usar o objeto'],1,'Objeto inválido não nasce; a violação vira OutputParsingException.'),
  devil:Q('String com parse manual é mais seguro: eu controlo tudo. Certo?',['Certo','Depende: você ganha controle, mas reescreve a extração do JSON que o framework já faz (ex.: texto antes do JSON)','Errado: String não pode ser retorno de AI Service'],1,'Verificado: o conversor da 1.24.1 extraiu o JSON de “Claro! Aqui está: {…}”.'),
  explica:'Com retorno record, o framework pede JSON (texto anexado ou ResponseFormat, conforme o modelo) e converte. Ele é tolerante: extrai JSON do meio do texto e preenche ausentes com o padrão do tipo. A correção é sua: construtor compacto valida; a falha vira OutputParsingException, que você trata (nova tentativa ou erro explícito).',
  reteste:Q('Com validação no construtor, o chamado sem prioridade vira…',['Prioridade 0','Erro explícito tratável','Prioridade 1 (o framework corrige)'],1,'Melhor um erro visível que um dado errado.'),
  tarefa:{texto:'Faça <b>16 mensagens seguidas</b> sem erro silencioso, com pelo menos <b>2 chamados (turno 4) certos</b>.',setup:{record:false,valida:false},check:P=>{const h=limpo(P,HN);return !!h&&okT(h,4)>=2},dica:'Duas peças: quem converte o JSON e quem garante que o valor faz sentido.',ok:'O framework converte; o record garante o invariante.'}},
 {id:'rag',nome:'RAG com ContentRetriever',curto:'RAG',
  main:Q('minScore 0,90; o trecho certo tem 0,82 (ilustrativo). Turno 3?',['Usa o trecho','Responde sem a política','Lança exceção de RAG vazio'],1,'Filtrado.',{setup:{minScore:.9},rotulo:'minScore 0,90',ate:P=>(P.c.silencio||0)>=1,tempo:16,resultado:P=>`${P.c.silencio||0} respostas de troca sem política.`}),
  nar:Q('Onde o AI Service põe os trechos, por padrão, na 1.24.1?',['Numa SystemMessage nova','Anexados à mensagem do usuário, após “Answer using the following information:”','Como resultado de uma tool'],1,'Saída capturada com um ChatModel falso.'),
  devil:Q('minScore 0 é o mais seguro: nunca perde trecho. Certo?',['Certo','Não: entra trecho irrelevante, custa tokens e pode distrair o modelo','Certo, porque maxResults deixa de valer'],1,'Calibre com dados reais e eval (lab Evals).'),
  explica:'EmbeddingStoreContentRetriever embute a pergunta, busca no store e devolve até <code>maxResults</code> trechos com score ≥ <code>minScore</code>. O AI Service cola os trechos no prompt. Calibrar minScore é decisão empírica: medir similaridade dos acertos e erros no seu corpus.',
  reteste:Q('Zero trechos acima do minScore. O framework…',['Lança exceção','Chama o modelo sem contexto','Repete a busca com minScore 0'],1,'Sem erro: por isso vale instruir “se não houver base, diga que não sabe” e medir.'),
  tarefa:{texto:'Com o retriever ligado, faça <b>16 mensagens seguidas</b> sem erro silencioso, com as perguntas de troca (turno 3) certas.',setup:{minScore:.9},restricao:c=>c.rag,check:P=>{const h=limpo(P,HN);return !!h&&okT(h,3)>=2},dica:'Compare o limiar com a similaridade do trecho certo mostrada nos Cenários.',ok:'O trecho da política entra no prompt e a resposta tem base.'}},
 {id:'custo',nome:'Custo de abstração: chamadas e tokens',curto:'Custo',
  main:Q('Tool sempre falhando, limite padrão, modelo insistente. Chamadas por pergunta?',['2','3','101'],2,'Limite padrão 100 na versão testada.',{setup:{falhaTool:true},rotulo:'API fora',ate:P=>(P.c.explicito||0)>=1,tempo:10,resultado:P=>`Máx. chamadas: ${Math.max(0,...(P.s.hist||[]).slice(-HN).map(x=>x.calls))}.`}),
  nar:Q('Qual configuração do builder limita as idas e voltas de tool?',['maxResults','maxToolCallingRoundTrips','withMaxMessages'],1,'Verificado na 1.24.1.'),
  devil:Q('Com limite baixo, perguntas legítimas que precisam de várias tools vão falhar. Então deixe 100. Certo?',['Certo','Não: escolha pelo maior fluxo legítimo medido, e trate a exceção; 100 é teto de segurança, não orçamento','Certo, o custo de chamadas extras é desprezível'],1,'Limite é orçamento por mensagem.'),
  explica:'O framework esconde chamadas: cada ida e volta de tool é uma chamada paga; RAG adiciona uma chamada de embedding e tokens de trechos; saída em record pode adicionar texto ao prompt. Torne visível: métrica de chamadas e tokens por mensagem, <code>log-requests</code> em ambiente de teste, limite de idas e voltas compatível com o fluxo real.',
  reteste:Q('Como descobrir o prompt que o AI Service realmente envia?',['Lendo o código da interface','Log do request ou ChatModel falso em teste','Perguntando ao modelo qual prompt recebeu'],1,'A interface não mostra o texto acrescentado.'),
  tarefa:{texto:'Com a <b>API de pedidos fora</b>, faça <b>16 mensagens seguidas</b> com no máximo <b>4 chamadas</b> ao modelo por mensagem e sem erro silencioso.',setup:{falhaTool:true},restricao:c=>c.tools&&c.falhaTool,check:P=>{const h=limpo(P,HN);return !!h&&Math.max(...h.map(x=>x.calls))<=4},dica:'Não dá para consertar a API nem esconder a tool. Que orçamento o builder aceita?',ok:'A falha da tool vira exceção rápida e barata, em vez de 101 chamadas pagas.'}}],

diagnostico:[
 Q('Num AI Service com @MemoryId, o que é obrigatório configurar?',['chatMemory','chatMemoryProvider','contentRetriever','Não sei'],1,'',{skill:'memoria'}),
 Q('Uma pergunta que usa uma @Tool custa, no caso feliz…',['1 chamada ao modelo','2 chamadas ao modelo','0: a tool responde direto','Não sei'],1,'',{skill:'tools'}),
 Q('Record com campo int e o modelo omite o campo. Sem validação, o valor fica…',['null','0','Exceção','Não sei'],1,'',{skill:'saida'}),
 Q('Onde o AI Service coloca os trechos de RAG por padrão (1.24.1)?',['Na mensagem do usuário','Numa tool','Não envia','Não sei'],0,'',{skill:'rag'}),
 Q('Qual chamada é mais transparente para um resumo único, sem memória nem tool?',['AI Service com memória','SDK oficial do provedor','Dois frameworks','Não sei'],1,'',{skill:'custo'})],

final:{pergunta:Q('Atendimento em produção: respostas de pedido inventadas, clientes vendo pedidos de outros, chamados com prioridade 0 e trocas sem política. Por onde começar?',['Trocar o modelo por um maior','Auditar a montagem do AI Service: tool registrada, memória por @MemoryId com janela adequada, record validado, retriever calibrado','Tirar o framework e reescrever tudo no SDK'],1,'Os quatro sintomas são de configuração das peças, não de capacidade do modelo; reescrever pode ser decisão futura, não primeiro passo.',{setup:{janela:4,porCliente:false,tools:false,valida:false,minScore:.9},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Partindo da pane, mantenha <b>memória, retriever e record ligados</b> e chegue a <b>16 mensagens seguidas</b> sem erro silencioso nem contexto vazado, com pelo menos <b>12 certas</b> e no máximo <b>2 chamadas</b> ao modelo por mensagem.',setup:{janela:4,porCliente:false,tools:false,valida:false,minScore:.9},restricao:c=>c.janela>0&&c.rag&&c.record,
  check:P=>{const h=limpo(P,HN);return !!h&&h.filter(x=>x.r==='ok').length>=12&&Math.max(...h.map(x=>x.calls))<=2},dica:'Cinco sintomas, quatro peças: memória (duas coisas), tool, record e retriever. Ajuste e espere a janela de 16 se renovar.',ok:'Cada peça do framework configurada para preservar correção: conversa isolada e completa, dado consultado, trecho com base e record válido.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · A conta subiu sem mudar o tráfego',partes:[['Cenário.','Depois de adicionar 6 tools ao Atendente, o custo por conversa cresceu, mas o número de mensagens não.'],['Leitura.','Toda chamada leva a especificação de todas as tools, e cada uso de tool é mais uma chamada. Métrica de chamadas e tokens por mensagem mostraria isso no dia.','mid'],['Correção.','Separar AI Services por caso de uso com só as tools necessárias; limite de idas e voltas; dashboard de chamadas por mensagem.']]},
  {q:'Caso 2 · O upgrade que mudou a resposta',partes:[['Cenário.','Após subir a versão do framework, a taxa de chamados com JSON inválido mudou.'],['Leitura.','O texto anexado para pedir JSON, ou o uso de ResponseFormat, depende da versão e do suporte declarado pelo modelo.','mid'],['Correção.','Versão fixada por BOM, teste com ChatModel falso que compara o ChatRequest enviado, e eval antes de promover.']]},
  {q:'Caso 3 · Só um resumo',partes:[['Cenário.','Um serviço chama o LLM uma vez por documento para resumir. Adotaram AI Services “para padronizar”.'],['Leitura.','Nenhuma peça além do modelo é usada; a abstração só adiciona dependência e prompt escondido.','mid'],['Correção.','SDK oficial ou ChatModel de baixo nível com o prompt explícito e testado.']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['chatMemory em bean singleton','Mistura usuários. Use chatMemoryProvider + @MemoryId com id autenticado.'],
  ['Janela pequena com tools','Pedido e resultado de tool ocupam a janela e empurram o contexto útil para fora.'],
  ['Record sem invariantes','Campo ausente vira valor padrão; valide no construtor compacto.'],
  ['Limite de tools alto','Falha de tool vira dezenas de chamadas pagas; ajuste maxToolCallingRoundTrips ao fluxo real.'],
  ['Nunca ler o prompt gerado','Ative log de request em teste ou use ChatModel falso; fixe o texto em teste de contrato.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','ChatModel · mensagens · SDK oficial × framework'],['Peças','ChatMemory e @MemoryId · @Tool e laço de tools · record e conversão · ContentRetriever e EmbeddingStore'],['Operação','prompt escondido · chamadas e tokens por mensagem · limite de idas e voltas · teste com ChatModel falso · upgrade de versão'],['Integração','Spring Boot starter · @AiService · propriedades de log']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Agentes” (laços com várias tools e decisões)','Lab “Guardrails” (validação de entrada e saída)','Lab “Evals” (medir antes de trocar prompt, modelo ou versão)','Lab “LLMOps” (observabilidade de chamadas e custo)']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.langchain4j.dev/">Documentação do LangChain4j</a>','<a href="https://github.com/langchain4j/langchain4j">Repositório langchain4j no GitHub</a>','<a href="https://github.com/anthropics/anthropic-sdk-java">Anthropic Java SDK</a>','Conferência local: LangChain4j 1.24.1, langchain4j-anthropic 1.24.1, starters 1.24.1-beta34, anthropic-java 3.17.0 (dez/2026)']}]
};

/* ---------- bancada: o prompt que o AI Service monta ---------- */
window.TEMA.labExtra=function(box,{P,el,H,codeBlock}){
 let t=1;const out=el('div',{class:'stack'});
 const msgs=()=>{const c=P.cfg,L=[];
  L.push('---- chamada 1  (ilustração montada a partir da saída real da 1.24.1)');
  L.push('SYSTEM: Você atende a Livraria Fictícia.');
  if(c.janela>0){let n=0;for(let i=1;i<t;i++)n+=i<=2&&c.tools?4:2;L.push(`(memória ${c.porCliente?'deste cliente':'de TODOS os clientes'}: janela de ${c.janela} mensagens contando a system e esta; a conversa já tem ${n} antes deste turno${n+2>c.janela?', então as mais antigas saem':''})`)}
  let u='USER: '+(t===4?'Abra um chamado para: livro chegou rasgado':TURNO[t]);
  if(t===3&&c.rag){const n=trechos(c);if(n)u+='\n\nAnswer using the following information:\nTrocas em até 7 dias corridos.'+(n>1?'\n\nFrete grátis acima de R$ 100.':'')}
  if(t===4&&c.record)u+='\nYou must answer strictly in the following JSON format: {\n"categoria": (type: string),\n"prioridade": (type: integer),\n"resumo": (type: string)\n}';
  L.push(u);
  if(c.tools)L.push('tools: [statusPedido(numero)]  (especificação enviada em toda chamada)');
  if(t<=2&&c.tools){L.push('','---- chamada 2','… mesmas mensagens +','AI: [pedido de tool statusPedido {"numero":"123"}]',c.falhaTool?'TOOL_EXECUTION_RESULT: erro (API fora)':'TOOL_EXECUTION_RESULT: pedido 123: enviado');
   if(c.falhaTool)L.push('','… até '+(LIM[c.maxIdas]+1)+' chamadas e então exceção (maxToolCallingRoundTrips = '+LIM[c.maxIdas]+')')}
  return L.join('\n')};
 const draw=()=>out.replaceChildren(codeBlock(msgs()));
 const row=el('div',{class:'row'});
 [1,2,3,4].forEach(i=>{const b=el('button',{class:'seg'+(i===t?' on':''),on:{click:()=>{t=i;row.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');draw()}}},'Turno '+i);row.append(b)});
 const upd=el('button',{on:{click:draw}},'Atualizar com a configuração atual');
 box.append(H('h3',null,'Bancada · o prompt que você não escreveu'),H('p','muted','Escolha o turno. O texto em inglês é o que a LangChain4j 1.24.1 acrescentou nos testes com um ChatModel falso; confira na sua versão com log de request.'),row,upd,out);draw()};
})();
