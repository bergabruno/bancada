/* Tema: Saída estruturada (migra o "Lab de Saída Estruturada"). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const MOD=['instrução no prompt','modo JSON','JSON Schema (constrained)','tools strict + schema'];
const MODC=['prompt','json','schema','tools'];
const val=P=>P.c.resp?Math.round((P.c.rOk||0)/P.c.resp*100):0;
const okV=(P,n,m)=>(P.c.resp||0)>=n&&val(P)>=(m||90);
const BACK=i=>Math.min(30,Math.pow(2,i));

function gera(c,R,tent,s){const t=.5+c.temp,m=c.modo,h=tent>0&&c.erroNoPrompt?.5:1;
 if(c.maxTok<200&&R()<(200-c.maxTok)/200)return 'trunc';
 if(R()<[.15,0,0,0][m]*t*h)return 'sintaxe';
 if(R()<[.08,.08,0,0][m]*t*h)return 'campo';
 if(R()<[.10,.10,.01,.01][m]*t*h)return 'enum';
 if(R()<.04*h)return 'negocio';
 return 'ok'}
const MSG={trunc:'stop_reason max_tokens: JSON cortado no meio',sintaxe:'“Claro! Aqui está:” antes do JSON',campo:'campo obrigatório ausente (confianca)',enum:'"confianca":"MÉDIA" (com acento)',negocio:'resposta vazia / valor fora da regra'};

function pedido(P){const c=P.cfg,s=P.s,R=P.rand;const acao=R()<c.precisaTool/100;let lat=0,chamadas=0,r,why;
 const fimR=(res,w,path)=>{r=res;why=w;s.lastLat=Math.round(lat*10)/10;s.maxLat=Math.max(s.maxLat,s.lastLat);s.ult={r,why};s.chamadas+=chamadas;s.n++;
  const go=()=>{P.count('resp');if(r==='ok')P.count('rOk');else if(r==='mid')P.count('rMid');else P.count('rFail');P.win('resp',r);P.log('pedido',{r,why,lat:s.lastLat,chamadas})};
  P.path(path,r==='ok'?'ok':r==='mid'?'mid':'fail',go)};
 /* transporte */
 if(R()<c.falhaRede/100){chamadas=c.retryClient+1;
  if(!c.timeout){lat=999;P.count('pend');return P.send('prompt','model','fail',()=>{P.flash('model','alert');fimR('fail','sem timeout: a thread ficou pendurada esperando o modelo',['model','parser'])})}
  lat=c.timeout*(c.retryClient+1);for(let i=0;i<c.retryClient;i++)lat+=BACK(i);P.count('e503');
  return P.send('prompt','model','fail',()=>fimR('mid',`ModeloIndisponível após ${chamadas} chamada(s) do cliente: 503 em ${Math.round(lat)} s`,['model','parser','valida','svc','err']))}
 /* ação que exige tool */
 if(acao&&c.modo<3){chamadas=1;lat=2;P.count('semTool');return P.send('prompt','model','ok',()=>fimR('fail','precisava chamar simularParcela, mas não havia tool: o modelo “calculou” de cabeça',['model','parser','valida','dom','ok']))}
 /* geração + validação + retry */
 let tent=0;
 const tenta=()=>{chamadas++;lat+=2*Math.max(.25,c.maxTok/400)+(acao?1.5:0);const g=gera(c,R,tent,s);
  P.send('prompt','model','ok',()=>{
   const parseFail=g==='sintaxe'||g==='trunc';
   P.send('model','parser',parseFail?'fail':g==='ok'?'ok':'mid',()=>{
    if(parseFail)return invalido(g);
    P.send('parser','valida',g==='ok'?'ok':'mid',()=>{
     if(g==='ok')return fimR('ok',tent?`válida na tentativa ${tent+1}`:'válida de primeira',['valida','dom','ok']);
     if(c.validaDominio)return invalido(g);
     P.count('lixo');fimR('fail',`passou sem validação: ${MSG[g]} chegou ao sistema`,['valida','dom','ok'])})})})};
 const invalido=g=>{P.flash('valida','alert');P.send('valida','svc','mid',()=>{
  if(tent<c.retries){tent++;P.count('retry');P.send('svc','prompt','mid',tenta,{ring:true});return}
  P.count('e502');fimR('mid',`${MSG[g]} em ${tent+1} tentativa(s): 502 com ProblemDetail`,['svc','err'])})};
 tenta()}

const palco={
 nodes:[
  {id:'rec',label:'record',x:.1,y:.16},{id:'schema',label:'Schema',x:.36,y:.16},{id:'prompt',label:'Prompt',x:.62,y:.16},{id:'model',label:'Modelo',x:.88,y:.16},
  {id:'svc',label:'Service',x:.36,y:.5},{id:'valida',label:'Validação',x:.62,y:.5},{id:'parser',label:'Parser',x:.88,y:.5},
  {id:'err',label:'502/503',x:.1,y:.84},{id:'ok',label:'200',x:.36,y:.84},{id:'dom',label:'Domínio',x:.62,y:.84}],
 edges:[{from:'rec',to:'schema'},{from:'schema',to:'prompt'},{from:'prompt',to:'model'},{from:'model',to:'parser'},{from:'parser',to:'valida'},{from:'valida',to:'svc'},
  {from:'svc',to:'prompt',dash:true,show:c=>c.retries>0},{from:'svc',to:'err'},{from:'valida',to:'dom'},{from:'dom',to:'ok'}],
 defaults:{carga:10,modo:1,temp:.2,maxTok:600,validaDominio:true,retries:1,erroNoPrompt:false,falhaRede:0,timeout:90,retryClient:0,precisaTool:0},
 controls:[
  {type:'range',key:'carga',label:'Pedidos por minuto',min:0,max:20},
  {type:'range',key:'modo',label:'Como pedir a estrutura',min:0,max:3,fmt:v=>MOD[v]},
  {type:'range',key:'temp',label:'Temperatura',min:0,max:1.5,step:.1,fmt:v=>(+v).toFixed(1)},
  {type:'range',key:'maxTok',label:'max_tokens',min:50,max:1000,step:50},
  {type:'toggle',key:'validaDominio',label:'Validação no domínio (enum, regras)'},
  {type:'range',key:'retries',label:'Novas tentativas para saída inválida',min:0,max:3},
  {type:'toggle',key:'erroNoPrompt',label:'Reenviar o erro de validação no retry'},
  {type:'range',key:'falhaRede',label:'Modelo fora do ar / lento',min:0,max:40,step:5,fmt:v=>v+'%'},
  {type:'range',key:'timeout',label:'read-timeout',min:0,max:120,step:10,fmt:v=>v?v+' s':'nenhum'},
  {type:'range',key:'retryClient',label:'Retry do cliente (Spring AI)',min:0,max:10},
  {type:'range',key:'precisaTool',label:'Pedidos que exigem uma ação (tool)',min:0,max:80,step:10,fmt:v=>v+'%'}],
 presets:[
  {label:'Projeto (F1)',cfg:{}},
  {label:'Só instrução no prompt, temperatura alta',cfg:{modo:0,temp:1.2,retries:0}},
  {label:'Derrubar a validação no domínio',cfg:{validaDominio:false}},
  {label:'Modelo cai, sem timeout, retry padrão',cfg:{falhaRede:25,timeout:0,retryClient:10}},
  {label:'max_tokens curto',cfg:{maxTok:100,modo:2}},
  {label:'Cálculo sem tool',cfg:{precisaTool:40,modo:2}}],
 counters:[
  {key:'vC',label:'200 válidas',get:P=>P.c.resp?val(P)+'%':'—',dep:['resp']},
  {key:'lixo',label:'Inválido passou',tone:'fail'},
  {key:'e502',label:'502',tone:'mid'},
  {key:'e503',label:'503',tone:'mid'},
  {key:'chC',label:'Chamadas/pedido',get:P=>P.s.n?(P.s.chamadas/P.s.n).toFixed(2):'—',dep:['resp']},
  {key:'latC',label:'Pior latência',get:P=>!P.s.n?'—':P.s.maxLat>=999?'∞ (pendurada)':Math.round(P.s.maxLat)+' s',dep:['resp']}],
 windows:[{key:'resp',label:'Últimos pedidos',size:10}],
 legend:[['ok','200 com objeto válido'],['mid','erro explícito (502/503) ou retry'],['fail','inválido passou / pendurou / sem tool'],['mute','controle']],
 configNome:'application.yml + adapter (simulação)',
 init(){return {chamadas:0,n:0,lastLat:0,maxLat:0,ult:null}},
 tick(P){const c=P.cfg;if(c.carga>0)P.every('q',12/c.carga,()=>pedido(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('rec',{st:'on',sub:'SaidaModelo'});
  P.node('schema',{st:c.modo>=2?'on':c.modo===1?'mid':'off',sub:MODC[c.modo]});
  P.node('prompt',{st:'on',sub:'T '+(+c.temp).toFixed(1)+' · '+c.maxTok+' tok'});
  P.node('model',{st:c.falhaRede>=20?'alert':c.falhaRede?'mid':'on',sub:c.falhaRede?c.falhaRede+'% falha':'Ollama'});
  P.node('parser',{st:'on',sub:'convert()'});
  P.node('valida',{st:c.validaDominio?'on':'off',sub:c.validaDominio?'new Resposta()':'desligada'});
  P.node('svc',{st:c.retries?'on':'idle',sub:c.retries+' retry'+(c.erroNoPrompt?' + erro':'')});
  P.node('err',{st:(P.c.e502||P.c.e503)?'mid':'idle',sub:(P.c.e502||0)+' · '+(P.c.e503||0)});
  P.node('dom',{st:(P.c.lixo||P.c.semTool)?'alert':'on',sub:c.modo===3?'+ tools':'Resposta'});
  P.node('ok',{st:'idle',sub:(P.c.rOk||0)+' ok'})},
 configText(c){return [
  '# application.yml + adapter (simulação didática)',
  'spring.ai.ollama.chat.options:',
  '  format: '+(c.modo===0?'(nenhum)   # só instrução no prompt':c.modo===1?'json':'<JSON Schema de SaidaModelo>'),
  '  temperature: '+(+c.temp).toFixed(1),
  '  num_predict: '+c.maxTok+'   # max_tokens',
  '  tools: '+(c.modo===3?'[simularParcela, consultarMargem]   # fase 1; schema na fase 2':'[]'),
  'spring.ai.retry.max-attempts: '+c.retryClient+'   # 2.1.0: N retries = N+1 chamadas',
  'spring.ai.ollama.read-timeout: '+(c.timeout?c.timeout+'s':'# ausente: espera para sempre'),
  'service:',
  '  novas_tentativas_saida_invalida: '+c.retries,
  '  reenviar_erro_de_validacao: '+c.erroNoPrompt,
  'dominio:',
  '  validar_no_construtor: '+c.validaDominio,
  '# o que chega (simulação)',
  'modelo_indisponivel: '+c.falhaRede+'%',
  'pedidos_que_exigem_tool: '+c.precisaTool+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.ult)t.push(`Último pedido: <b>${s.ult.r==='ok'?'200 válido':s.ult.r==='mid'?'erro explícito':'problema'}</b>, ${s.ult.why}; ${s.lastLat>=999?'sem fim':s.lastLat+' s'}.`);
  if(P.c.resp)t.push(`<b>${val(P)}%</b> de 200 válidas em ${P.c.resp}; ${(s.chamadas/s.n).toFixed(2)} chamada(s) ao modelo por pedido.`);
  if(P.c.lixo)t.push(`<b>${P.c.lixo}</b> objeto(s) inválido(s) entraram no sistema.`);
  t.push(`Modo: <b>${MOD[c.modo]}</b>.`);return t.join(' ')}
};

/* ---------- conteúdo migrado + structured outputs × function calling ---------- */
const CON=[
 ['Predição do próximo token','O modelo recebe uma sequência de tokens e devolve uma distribuição de probabilidade para o próximo.','A geração é um laço: escolher um token, anexar, repetir até um token de fim ou o limite num_predict/max_tokens. Cada token condiciona o seguinte. (Aprofundado no lab LLM por dentro.)','O autocompletar do celular, treinado com uma fração enorme da internet.','“O prazo máximo do consignado INSS é de” → “108” ou “84” (redação antiga).','Para entender por que o formato quebra: o modelo completa com o provável.'],
 ['Temperatura, top-k e top-p','Parâmetros que reformatam a distribuição antes do sorteio.','Temperatura divide os logits; top-k mantém os k mais prováveis; top-p o menor conjunto que soma p. Temperatura 0 = greedy.','Um júri: temperatura baixa dá o voto ao favorito.','O projeto usa temperatura 0 para extração e juiz.','Baixa para extração, classificação e JSON.'],
 ['Modo JSON e saída por schema','O servidor restringe os tokens permitidos para que o texto seja JSON (e, com schema, siga a estrutura).','Constrained decoding: a cada passo só os tokens compatíveis com a gramática do schema são permitidos. No Ollama, format: "json" garante sintaxe; format com JSON Schema restringe campos e tipos. Na API da Anthropic (estado em dez/2026): output_config.format com json_schema, sem beta header; o antigo output_format pedia o header structured-outputs-2025-11-13. OpenAI: response_format json_schema com strict.','Formulário com campos fixos em vez de folha em branco.','Mesmo com JSON válido, o modelo pode mandar "confianca":"MUITO_ALTA" se o schema não tiver enum.','Sempre que o consumidor da resposta é código.'],
 ['Limites do schema','O que o constrained decoding não garante.','Regras de negócio (CPF válido, parcela ≤ margem) ficam fora. Na Anthropic: additionalProperties precisa ser false; minimum/maxLength e afins podem ser removidos do schema pelo SDK e virar descrição; schema complexo demais dá 400; refusal e max_tokens podem devolver saída fora do schema; o modelo pode mudar a caixa de enums. Confira a documentação do seu provedor.','O formulário garante que o campo CPF tem 11 dígitos, não que o CPF existe.','stop_reason: "max_tokens" → JSON cortado.','Sempre: schema reduz erro de forma, não de conteúdo.'],
 ['BeanOutputConverter','Componente do Spring AI que gera um JSON Schema a partir de uma classe Java e converte o texto de volta.','getFormat() devolve instruções a anexar ao prompt; convert(texto) faz o parse com Jackson. Se o modelo devolver algo fora do formato, lança exceção na conversão.','Molde e desmoldagem.','O projeto separa call().content() (pode falhar por rede) de converter.convert() (pode falhar por formato).','Quando a resposta vira um record Java.'],
 ['Validação no domínio','O tipo de domínio se recusa a existir em estado inválido.','Pergunta vazia ou com mais de 1.000 caracteres é rejeitada. Resposta exige texto e confiança válidos. Nenhum objeto inválido chega ao resto do sistema, venha do usuário ou do modelo.','O porteiro que confere o crachá, mesmo de quem já passou pela recepção.','new Resposta("", ALTA) → IllegalArgumentException.','Sempre: trate a saída do LLM como entrada não confiável.'],
 ['Exceções que dizem o que repetir','Falhas diferentes viram exceções diferentes, com tratamentos diferentes.','ModeloIndisponivelException (rede, timeout, 5xx) → 503, sem retry no service. RespostaInvalidaDoModeloException (formato) → uma nova tentativa, depois 502. Reenviar a mensagem de erro no retry costuma ajudar o modelo a corrigir.','Ligação que caiu × pessoa que respondeu outra coisa.','“confianca deve ser ALTA, MEDIA ou BAIXA; recebi MÉDIA”.','Em qualquer integração com LLM.'],
 ['Timeouts e o retry escondido','O cliente HTTP do Ollama não tem timeout por padrão, e o Spring AI tem um retry próprio.','No Spring AI 2.1.0, spring.ai.retry.max-attempts vira maxRetries: N significa N+1 chamadas. O padrão efetivo dava 11 chamadas com backoff ×5: minutos. O projeto usa max-attempts: 0, connect-timeout: 2s, read-timeout: 90s.','Retry em cascata: 3 × 3 × 3 = 27 chamadas.','Pior caso conhecido: 90 s até o 503, provado com WireMock.','Antes de colocar qualquer chamada a LLM em produção.'],
 ['Function calling × structured outputs','Function calling: o modelo decide chamar uma ação e devolve argumentos estruturados; structured outputs: a resposta final segue um schema.','Use tools quando o modelo precisa buscar ou calcular algo (simularParcela, consultarMargem) e o resultado volta como dado; use schema na resposta final que vai para o seu código. Com strict: true, os argumentos da tool também seguem o schema. No projeto (F6b), tools + format json juntos travaram o Ollama: daí duas fases (fase 1 decide tools, fase 2 formata).','Pedir para o estagiário ligar para o RH (tool) × pedir que preencha o formulário (schema).','“Quanto fica a parcela de R$ 10 mil em 84x?” → tool; a resposta final → schema.','Ação ou dado externo → tool; formato da resposta → schema.']];
const QUIZ=[
 ['Com temperatura 0, o que o modelo faz a cada passo?',['Sorteia entre os 10 mais prováveis','Escolhe sempre o token mais provável','Gera tokens aleatórios','Desliga o modelo'],1,'Greedy.'],
 ['O modelo devolveu JSON válido com "confianca":"MÉDIA". O que acontece no projeto?',['Aceita','Vira 503','A construção falha, é saída inválida, há uma nova tentativa','O guardrail corrige o acento'],2,'RespostaInvalidaDoModelo: uma nova tentativa antes do 502.'],
 ['O Ollama não respondeu em 90 s. Qual status e por quê?',['502, saída inválida','503, modelo indisponível, sem retry no service','500 genérico','200 com resposta vazia'],1,'Timeout é falha de transporte.'],
 ['Top-p = 0,5 significa:',['Metade do vocabulário','O menor conjunto de tokens cuja probabilidade somada passa de 50%','Temperatura 0,5','50% de chance de parar'],1,'Nucleus sampling.'],
 ['spring.ai.retry.max-attempts: 3 no Spring AI 2.1.0. Quantas chamadas no pior caso?',['3','4','11','1'],1,'N retries = N+1 chamadas.']];
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

window.TEMA={
id:'saida-estruturada',titulo:'Saída estruturada: JSON Schema, validação, retry e function calling',curto:'Saída estruturada',alvo:4,
premissa:'Nível assumido: intermediário. Migra o lab de Saída Estruturada do projeto pessoal Assistente Consignado (Spring AI + Ollama, normas públicas do INSS). Taxas de erro do palco são didáticas; APIs dos provedores conferidas em dez/2026.',
palco,
inicio:{titulo:'Do texto livre a um objeto Java validado',
 lead:'Um LLM só prevê o próximo token. Saída estruturada é a disciplina de forçar essa previsão a caber num formato (JSON Schema) e de validar no código o que voltou, porque o modelo às vezes erra. E, quando o modelo precisa agir (calcular, consultar), é function calling, não formato.',
 pontos:[['Por que existe','Sistemas não consomem prosa: precisam de campos (resposta, confianca, foraDeEscopo). E modelos pequenos erram formato com frequência.'],
  ['Que problema resolve','Respostas que não fazem parse, enums inventados (“MÉDIA” com acento), campos faltando, texto antes do JSON, chamadas que travam por minutos.'],
  ['Onde se usa','Extração de documentos, classificação, roteamento de intenção, preenchimento de formulários, qualquer endpoint que devolve JSON gerado por LLM.'],
  ['O palco','record → schema → prompt → modelo → parser → validação no domínio → 200. Inválido volta ao service (retry) ou vira 502; modelo fora vira 503.']]},
labIntro:'Mexa nos controles. O application.yml muda junto. Abaixo, as duas bancadas do lab anterior: sampling do token de confiança e o pipeline de validação com retry.',

context:[
 {titulo:'O endpoint da F1',cfg:{},texto:'Modo JSON, temperatura baixa, validação no construtor de Resposta, uma nova tentativa só para saída inválida. Quase tudo sai 200; o resto vira 502 explícito.',olhe:'o token passando por Parser e Validação até o 200, e um ou outro voltando pelo Service (retry).',foco:['parser','valida','dom']},
 {titulo:'Só instrução no prompt',cfg:{modo:0,temp:1.2,retries:0},texto:'Sem modo JSON nem schema e com temperatura alta, o modelo escreve “Claro! Aqui está:” antes do JSON, esquece campos e inventa enums.',olhe:'tokens vermelhos no Parser e o contador de 502.',foco:['schema','parser']},
 {titulo:'Schema no servidor',cfg:{modo:2,temp:.2,retries:0},texto:'Com JSON Schema, o servidor só permite tokens compatíveis: sintaxe, campos e enums garantidos. Sobram as regras de negócio.',olhe:'quase tudo azul, mesmo sem retry.',foco:['schema','model']},
 {titulo:'Sem validação no domínio',cfg:{modo:2,validaDominio:false},texto:'O schema não sabe que resposta vazia ou valor fora da regra é inválido. Sem o construtor validando, esse lixo entra no sistema.',olhe:'o contador “Inválido passou” e o Domínio vermelho.',foco:['valida','dom']},
 {titulo:'Modelo cai, sem timeout',cfg:{falhaRede:25,timeout:0,retryClient:10},texto:'Sem read-timeout, uma chamada pendurada segura a thread para sempre. Com o retry padrão do cliente, cada falha vira 11 chamadas com backoff.',olhe:'“Pior latência” infinita.',foco:['model']},
 {titulo:'Cálculo pede tool',cfg:{precisaTool:40,modo:3},texto:'Pedidos como “quanto fica a parcela?” precisam de uma ação. Com tools (strict), o modelo chama simularParcela e só depois formata a resposta pelo schema.',olhe:'o Domínio mostrando “+ tools” e as respostas azuis.',foco:['dom','schema']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Componentes',`<ul>${[['Tokens','Pedaços de texto que o modelo lê e gera, um por vez.'],['Logits e softmax','Pontuação por token do vocabulário, transformada em probabilidade.'],['Sampling','Temperatura, top-k e top-p decidem como escolher entre os tokens prováveis.'],['Modo JSON / schema','O servidor restringe a geração para produzir JSON válido (e, com schema, com os campos certos).'],['Converter','BeanOutputConverter gera as instruções de formato a partir de um record Java e converte o texto de volta.'],['Validação no domínio','O construtor de Resposta rejeita valores inválidos. É a última barreira.'],['Retry seletivo','Só repete o que vale repetir: saída inválida sim; modelo fora do ar segue o timeout.']].map(x=>`<li><b>${x[0]}.</b> ${x[1]}</li>`).join('')}</ul>`],
  ['No projeto (Assistente Consignado)','<p>POST /perguntas devolve {resposta, fontes, confianca, foraDeEscopo}, com Ollama em format: json, conversão separada da chamada e uma nova tentativa só para saída inválida. A F1 é o primeiro endpoint com LLM: pergunta em português, resposta estruturada, sem fontes ainda (chegam na F2).</p><ul><li>OllamaLanguageModelAdapter usa ChatClient e BeanOutputConverter; o formato-alvo vai embutido no prompt.</li><li>Ollama com format: "json" e think: false, como no smoke test.</li><li>ProblemDetail: 400 pergunta inválida, 502 saída inválida, 503 modelo indisponível; handler genérico 500 sem detalhe interno.</li><li>LlmWiringTest (WireMock com atraso) prova timeout → 503 e uma única chamada em erro 500.</li><li>Log INFO sem o texto da pergunta, só o tamanho; métricas assistente.llm.latencia e assistente.llm.falhas.</li></ul><p class="muted">Arquivos: OllamaLanguageModelAdapter.java, ResponderPerguntaService.java, Resposta.java, Confianca.java, LlmProperties.java, LlmWiringTest.java, http/perguntas.http.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto: seis cenas.</li><li>Passos: do record ao objeto validado.</li><li>Lab: bancadas de sampling e validação.</li><li>Cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['JSON válido × resposta válida','O modo JSON garante sintaxe. Campos certos, enums e regras de negócio são responsabilidade da validação.'],
  ['Temperatura 0 × determinismo','Reduz muito a variação, mas versões, quantização e hardware ainda mudam a saída.'],
  ['Retry do cliente × retry do service','O do cliente (Spring AI) repete erros de transporte; o do service repete saída inválida. Somados sem cuidado, multiplicam a latência.'],
  ['Function calling × structured outputs','Tool = o modelo pede uma ação; schema = forma da resposta final.']]}],

passosCfg:{},
passos:[
 {titulo:'Do record Java ao objeto validado',passos:fl([
  ['O record define o contrato','A classe de saída do adapter descreve os campos que o modelo deve preencher.','record SaidaModelo(String resposta, Confianca confianca,\n                   boolean foraDeEscopo, boolean contextoSuficiente,\n                   List<Integer> trechosUsados) {}'],
  ['O converter gera o schema','getFormat() produz um JSON Schema e o texto que pede ao modelo para respondê-lo.','var conv = new BeanOutputConverter<>(SaidaModelo.class);\n→ String formato = conv.getFormat();   // instruções + JSON Schema'],
  ['Monta o prompt','System (prompt versionado .st) + pergunta delimitada por &lt;pergunta&gt; + instruções de formato.',null],
  ['O modelo gera','format: json (ou schema), temperatura baixa, think: false. Falha de rede ou timeout aqui vira ModeloIndisponivelException.','String texto = chatClient.prompt(prompt).call().content();\n// {"resposta":"São até 108 parcelas.","confianca":"MÉDIA","foraDeEscopo":false}'],
  ['Conversão','Jackson converte o texto. Se falhar, RespostaInvalidaDoModeloException.','try { saida = conv.convert(texto); }\n→ catch (RuntimeException e) { throw new RespostaInvalidaDoModeloException(e); }'],
  ['Validação no domínio','"MÉDIA" com acento não é valor do enum Confianca: a construção falha e vira saída inválida.','public Resposta {\n→   if (texto == null || texto.isBlank()) throw new IllegalArgumentException("texto vazio");\n    Objects.requireNonNull(confianca);\n}'],
  ['Service decide repetir','Saída inválida: uma nova tentativa (opcionalmente com o erro no prompt). Falhou de novo: 502. Nunca repete erro de transporte (isso é 503).','catch (RespostaInvalidaDoModeloException e) {\n→   if (tentativa++ < 1) return responder(pergunta, e.getMessage());\n    throw e;   // controller → 502 ProblemDetail\n}']],
  [{foco:['rec']},{foco:['schema'],caminho:['rec','schema']},{foco:['prompt'],caminho:['schema','prompt']},{foco:['model'],caminho:['prompt','model']},{foco:['parser'],caminho:['model','parser']},{foco:['valida','dom'],caminho:['parser','valida','dom']},{foco:['svc'],caminho:['valida','svc','prompt'],tipo:'mid'}])},
 {titulo:'Structured outputs × function calling (estado em dez/2026)',passos:fl([
  ['Ollama: format com schema','Passe o JSON Schema em format; temperatura 0.','{"model":"qwen3:8b","format":{"type":"object","properties":{...},"required":[...]},\n "options":{"temperature":0},"stream":false}'],
  ['Anthropic: output_config.format','JSON Schema na resposta final; sem beta header (o antigo output_format exigia structured-outputs-2025-11-13).','"output_config": {"format": {"type": "json_schema",\n→   "schema": {"type":"object","additionalProperties":false, ...}}}'],
  ['Strict tool use','strict: true na definição da tool: os argumentos seguem o schema.','"tools": [{"name":"simularParcela","strict":true,\n→  "input_schema":{"type":"object","properties":{"valor":{"type":"number"},"prazo":{"type":"integer"}},\n   "required":["valor","prazo"],"additionalProperties":false}}]'],
  ['Duas fases (lição da F6b)','Fase 1: o modelo decide as tools (prompt curto, sem JSON). Fase 2: formata a resposta final pelo schema.','// fase 1: tools, sem format   → resultados como dados\n// fase 2: format=schema, sem tools → SaidaModelo'],
  ['O que ainda pode sair errado','refusal, max_tokens, schema complexo demais (400), caixa de enum alterada. Valide sempre.','if (stop_reason == "max_tokens") → aumentar max_tokens ou repetir']],
  [{foco:['schema','model'],cfg:{modo:2}},{foco:['schema'],cfg:{modo:2}},{foco:['dom','model'],cfg:{modo:3,precisaTool:40}},{foco:['model','schema'],cfg:{modo:3,precisaTool:40}},{foco:['parser'],cfg:{modo:2,maxTok:100}}])}],

cenarios:[
 Q('Só instrução no prompt, temperatura 1,2, sem retry. O que mais aparece?',['200 sempre','502: texto antes do JSON, campos faltando, enums inventados','503','Nada'],1,
  'Sem restrição no servidor, formato é sugestão.',
  {titulo:'Só instrução',situacao:'Sem format, temperatura 1,2, sem retry.',skill:'schema',setup:{modo:0,temp:1.2,retries:0,carga:15},rotulo:'só prompt',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`${val(P)}% válidas; ${P.c.e502||0} respostas 502.`,
   erros:['Confiar em “responda SOMENTE em JSON”.']}),
 Q('JSON Schema no servidor e validação no domínio desligada. O que passa?',['Nada','Valores que respeitam o schema mas violam a regra (resposta vazia, valor fora da regra)','Erros de sintaxe','503'],1,
  'Schema garante forma; regra de negócio é do domínio.',
  {titulo:'Schema sem domínio',situacao:'Schema ligado, validação no domínio desligada.',skill:'validacao',setup:{modo:2,validaDominio:false,carga:15},rotulo:'sem validação',
   ate:P=>(P.c.lixo||0)>=1&&(P.c.resp||0)>=12,tempo:18,resultado:P=>`${P.c.lixo||0} objeto(s) inválido(s) entraram no sistema.`,
   erros:['Achar que schema = validação.']}),
 Q('Modo JSON, temperatura 0,8. Ligando 1 retry com o erro de validação no prompt, a taxa de 200 válidas:',['Cai','Sobe bastante, com ~1,2 chamada por pedido','Fica igual','Vai a 100% sem custo'],1,
  'Erros de formato são esporádicos: uma nova tentativa recupera a maioria, e o erro no prompt ajuda.',
  {titulo:'Retry seletivo',situacao:'Modo JSON, temperatura 0,8, 1 retry com erro no prompt.',skill:'retry',antes:{modo:1,temp:.8,retries:0},setup:{modo:1,temp:.8,retries:1,erroNoPrompt:true,carga:15},rotulo:'retry com erro',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`${val(P)}% válidas; ${(P.s.chamadas/Math.max(1,P.s.n)).toFixed(2)} chamadas/pedido.`,
   erros:['Retry ilimitado: dobra ou triplica a latência sem ganho.']}),
 Q('Modelo fora em 25% das vezes, sem read-timeout, retry do cliente em 10. Pior latência?',['90 s','Infinita: a thread fica pendurada','2 s','503 imediato'],1,
  'Sem timeout, espera para sempre; com o retry padrão, cada falha vira 11 chamadas com backoff.',
  {titulo:'Sem timeout',situacao:'25% de falha, sem timeout, retry do cliente 10.',skill:'timeouts',setup:{falhaRede:25,timeout:0,retryClient:10,carga:15},rotulo:'sem timeout',
   ate:P=>(P.c.pend||0)>=1,tempo:12,resultado:P=>`${P.c.pend||0} chamada(s) pendurada(s).`,
   erros:['Confiar no padrão do cliente HTTP.','Empilhar retries de cliente, service e gateway.']}),
 Q('max_tokens = 100 com schema ligado. O que acontece?',['Nada, o schema garante','JSON cortado no meio (stop_reason max_tokens) e parse falha','Resposta mais curta e válida','503'],1,
  'Constrained decoding não impede o corte por limite de tokens.',
  {titulo:'max_tokens curto',situacao:'Schema ligado, max_tokens 100.',skill:'schema',setup:{modo:2,maxTok:100,retries:0,carga:15},rotulo:'max_tokens 100',
   ate:P=>(P.c.resp||0)>=12,tempo:14,resultado:P=>`${val(P)}% válidas; ${P.c.e502||0} cortadas.`,
   erros:['Esquecer de olhar stop_reason.']}),
 Q('40% dos pedidos pedem um cálculo de parcela. Com schema e sem tools:',['O modelo chama a tool','O modelo responde no formato certo, mas calcula de cabeça (e pode errar)','502','503'],1,
  'Formato certo não é dado certo. Ação ou dado externo pede function calling.',
  {titulo:'Cálculo sem tool',situacao:'Schema ligado, sem tools, 40% de pedidos de cálculo.',skill:'tools',setup:{modo:2,precisaTool:40,carga:15},rotulo:'sem tool',
   ate:P=>(P.c.semTool||0)>=3,tempo:14,resultado:P=>`${P.c.semTool||0} cálculo(s) feitos de cabeça.`,
   erros:['Pedir no prompt “calcule com cuidado”.']})],

skills:[
 {id:'schema',nome:'JSON Schema e modos de saída',curto:'Schema',
  main:Q('Só instrução no prompt e temperatura alta. O que domina?',['200','502 por formato','503'],1,'Formato é sugestão.',
   {setup:{modo:0,temp:1.2,retries:0,carga:15},rotulo:'só prompt',ate:P=>(P.c.resp||0)>=10,tempo:12,resultado:P=>`${val(P)}% válidas.`}),
  nar:Q('O que format: "json" do Ollama garante?',['Campos e enums','Só sintaxe JSON','Regras de negócio'],1,'Campos exigem schema.'),
  devil:Q('Com schema no servidor, não preciso validar nada. Concorda?',['Sim','Não: regra de negócio, refusal, max_tokens e caixa de enum ainda escapam','Só em modelos pequenos'],1,'Schema reduz erro de forma.'),
  explica:'Do mais fraco ao mais forte: <b>instrução no prompt</b> → <b>modo JSON</b> (sintaxe) → <b>JSON Schema</b> (campos, tipos, enums via constrained decoding). Temperatura baixa e <b>max_tokens</b> suficiente. Mesmo assim, valide.',
  reteste:Q('stop_reason: "max_tokens" com schema ligado. O JSON…',['É válido','Pode estar cortado e inválido','Vira 503'],1,'Aumente max_tokens ou repita.'),
  tarefa:{texto:'Sem nenhum retry, faça <b>≥ 90%</b> de 200 válidas em 12 pedidos.',setup:{modo:0,temp:1.2,retries:0,carga:15},restricao:c=>c.retries===0,
   check:P=>okV(P,12)&&!(P.c.lixo),dica:'Schema no servidor e temperatura baixa (max_tokens ≥ 200). Reinicie.',ok:'Forma garantida pelo servidor.'}},
 {id:'validacao',nome:'Validação no domínio',curto:'Validação',
  main:Q('Schema ligado, validação no domínio desligada. O que entra no sistema?',['Nada inválido','Valores que violam regra de negócio','Só erros de sintaxe'],1,'Schema não conhece a regra.',
   {setup:{modo:2,validaDominio:false,carga:15},rotulo:'sem validação',ate:P=>(P.c.lixo||0)>=1,tempo:16,resultado:P=>`${P.c.lixo||0} inválidos passaram.`}),
  nar:Q('Onde fica a última barreira contra objeto inválido?',['No prompt','No construtor do tipo de domínio','No log'],1,'Tipo que não existe em estado inválido.'),
  devil:Q('Validar no domínio duplica o schema. Corte. Concorda?',['Sim','Não: domínio valida regra e protege de qualquer origem (usuário ou modelo)','Sim, se for strict'],1,'Defesa em profundidade.'),
  explica:'Trate a saída do LLM como <b>entrada não confiável</b>. O construtor de Resposta rejeita texto vazio, enum inválido e regra violada; isso vira RespostaInvalidaDoModelo (retry/502), nunca dado ruim no sistema.',
  reteste:Q('"confianca":"MÉDIA" com acento. O que pega?',['O parser JSON','O enum no domínio (valueOf)','Ninguém'],1,'JSON válido, valor inválido.'),
  tarefa:{texto:'Faça <b>12 pedidos</b> com <b>≥ 90%</b> de 200 válidas e <b>zero</b> inválidos no sistema.',setup:{modo:2,validaDominio:false,carga:15},
   check:P=>okV(P,12)&&!(P.c.lixo),dica:'Ligue a validação no domínio (e mantenha 1 retry). Reinicie.',ok:'Nada inválido passa.'}},
 {id:'retry',nome:'Retry seletivo',curto:'Retry',
  main:Q('Modo JSON, T 0,8, sem retry. Ligando 1 retry com erro no prompt…',['Piora','Recupera a maioria das saídas inválidas','Nada muda'],1,'Erros esporádicos.',
   {antes:{modo:1,temp:.8,retries:0},setup:{modo:1,temp:.8,retries:1,erroNoPrompt:true,carga:15},rotulo:'retry',ate:P=>(P.c.resp||0)>=10,tempo:12,resultado:P=>`${val(P)}% válidas.`}),
  nar:Q('O que o service repete?',['Tudo','Só saída inválida (formato)','Só timeout'],1,'Transporte vai para 503.'),
  devil:Q('Três retries é mais seguro que um. Concorda?',['Sim','Não: cada um soma latência; erros persistentes não melhoram; 1 retry recupera quase tudo','Sim, com backoff'],1,'Custo × ganho.'),
  explica:'<b>Inválido</b> → 1 nova tentativa, de preferência com a mensagem do erro no prompt → falhou de novo: <b>502</b> (ProblemDetail). <b>Transporte</b> → sem retry no service → <b>503</b>. Exceções diferentes deixam isso explícito.',
  reteste:Q('A segunda tentativa também veio inválida. Status?',['200','502','503'],1,'Bad Gateway: respondeu fora do contrato.'),
  tarefa:{texto:'Mantendo o <b>modo JSON</b> (sem schema), faça <b>≥ 90%</b> de 200 válidas em 12 pedidos com <b>≤ 1,5 chamada</b> por pedido.',setup:{modo:1,temp:.8,retries:0,carga:15},restricao:c=>c.modo===1,
   check:P=>okV(P,12)&&P.s.chamadas/P.s.n<=1.5,dica:'1 retry com o erro no prompt e temperatura baixa. Reinicie.',ok:'Retry barato e eficaz.'}},
 {id:'timeouts',nome:'Timeouts e retry do cliente',curto:'Timeouts',
  main:Q('Sem read-timeout e modelo travando. Pior latência?',['90 s','Infinita','2 s'],1,'Espera para sempre.',
   {setup:{falhaRede:25,timeout:0,retryClient:10,carga:15},rotulo:'sem timeout',ate:P=>(P.c.pend||0)>=1,tempo:12,resultado:P=>`${P.c.pend||0} penduradas.`}),
  nar:Q('max-attempts: 3 no Spring AI 2.1.0 dá quantas chamadas?',['3','4','11'],1,'N retries = N+1.'),
  devil:Q('Retry no cliente é sempre bom para falhas de rede. Concorda?',['Sim','Não sem orçamento: com timeout longo, cada retry soma minutos; some com retries de outras camadas','Sim, com backoff'],1,'Pior caso como número.'),
  explica:'Defina <b>connect-timeout</b> e <b>read-timeout</b> (o projeto: 2 s e 90 s), desligue ou limite o <b>retry do cliente</b> (max-attempts: 0) e calcule o <b>pior caso</b>: timeout × (retries + 1) + backoff. Prove com WireMock com atraso.',
  reteste:Q('read-timeout 30 s e 1 retry com backoff de 1 s. Pior caso?',['30 s','61 s','90 s'],1,'30 + 1 + 30.'),
  tarefa:{texto:'Com <b>25% de falha do modelo</b>, faça <b>10 pedidos</b> sem nenhuma chamada pendurada e com pior latência <b>≤ 60 s</b>.',setup:{falhaRede:25,timeout:0,retryClient:10,carga:15},restricao:c=>c.falhaRede>=25,
   check:P=>(P.c.resp||0)>=10&&!(P.c.pend)&&P.s.maxLat<=60,dica:'Defina read-timeout e reduza o retry do cliente (0 ou 1). Reinicie.',ok:'Pior caso conhecido e limitado.'}},
 {id:'tools',nome:'Function calling × structured outputs',curto:'Tools',
  main:Q('Pedidos de cálculo com schema e sem tools. O que acontece?',['O modelo chama a tool','Formato certo, cálculo de cabeça','502'],1,'Formato certo ≠ dado certo.',
   {setup:{modo:2,precisaTool:40,carga:15},rotulo:'sem tool',ate:P=>(P.c.semTool||0)>=2,tempo:12,resultado:P=>`${P.c.semTool||0} de cabeça.`}),
  nar:Q('Quando usar function calling?',['Para formatar a resposta','Quando o modelo precisa agir ou buscar dado externo','Sempre'],1,'Ação → tool; forma → schema.'),
  devil:Q('Uma única chamada com tools e format: json juntos é mais simples. Concorda?',['Sim','Depende do servidor: no projeto (Ollama) travou; duas fases (tools, depois schema) foi mais estável','Sim, sempre'],1,'Lição real da F6b.'),
  explica:'<b>Function calling</b>: o modelo pede uma ação com argumentos estruturados (strict: true garante o schema dos argumentos); o resultado volta como <b>dado</b>. <b>Structured outputs</b>: a resposta final segue o schema. Em modelos locais, separar em duas fases evita conflitos.',
  reteste:Q('O resultado da tool deve voltar como…',['Instrução (“diga ao usuário…”)','Dado (JSON), e o prompt manda redigir','Texto livre'],1,'Instrução vaza como resposta.'),
  tarefa:{texto:'Com <b>40% de pedidos de cálculo</b>, faça <b>12 pedidos</b> com <b>≥ 85%</b> válidas e <b>zero</b> cálculos de cabeça.',setup:{modo:2,precisaTool:40,carga:15},restricao:c=>c.precisaTool>=40,
   check:P=>okV(P,12,85)&&!(P.c.semTool),dica:'Use “tools strict + schema”. Reinicie.',ok:'Ação por tool, forma por schema.'}}],

diagnostico:[
 Q('format: "json" garante…',['Campos e enums','Sintaxe JSON','Regras de negócio','Não sei'],1,'',{skill:'schema'}),
 Q('Quem garante que "confianca" é ALTA, MEDIA ou BAIXA quando não há schema?',['O parser','O enum no domínio','O log','Não sei'],1,'',{skill:'validacao'}),
 Q('Timeout do modelo deve gerar…',['Retry no service e 502','503 sem retry no service','200 vazio','Não sei'],1,'',{skill:'retry'}),
 Q('Sem read-timeout explícito, uma chamada travada…',['Falha em 30 s','Pode esperar para sempre','Vira 502','Não sei'],1,'',{skill:'timeouts'}),
 Q('“Quanto fica a parcela?” pede…',['Só schema','Function calling (tool) e depois schema','Temperatura alta','Não sei'],1,'',{skill:'tools'})],

final:{pergunta:Q('Palco: só prompt, T 1,2, sem validação, sem retry, modelo caindo sem timeout, cálculos sem tool. O que corrigir <b>primeiro</b>?',['O schema','O que causa dano silencioso ou infinito: timeout e validação no domínio; depois schema, retry e tools','Só a temperatura','Trocar o modelo'],1,'Thread pendurada e dado inválido no sistema são piores que um 502.',
  {setup:{modo:0,temp:1.2,validaDominio:false,retries:0,falhaRede:20,timeout:0,retryClient:10,precisaTool:30},rotulo:'endpoint em pane',tempo:5}),
 tarefa:{texto:'Recupere: <b>12 pedidos</b>, <b>≥ 70%</b> de 200 válidas (há 20% de queda do modelo), <b>zero</b> inválidos no sistema, penduradas e cálculos de cabeça, pior latência <b>≤ 60 s</b>.',
  setup:{modo:0,temp:1.2,validaDominio:false,retries:0,falhaRede:20,timeout:0,retryClient:10,precisaTool:30,carga:15},restricao:c=>c.falhaRede>=20&&c.precisaTool>=30,
  check:P=>okV(P,12,70)&&!(P.c.lixo)&&!(P.c.pend)&&!(P.c.semTool)&&P.s.maxLat<=60,dica:'Tools + schema, T baixa, validação, 1 retry, timeout ≤ 30 s e retry do cliente 0. Reinicie.',ok:'Contrato estável e falhas explícitas.'}},

casos:[
 {tipo:'grupo',titulo:'Cases',blocos:[{tipo:'acordeao',intro:'Case 2 é do projeto pessoal (real); 1 e 3 são hipotéticos.',itens:[
  ['Case 1 · Classificar e-mails de suporte (hipotético)','<p><b>Contexto.</b> Separar e-mails em categorias para filas. <b>Problema.</b> O modelo responde “Acho que é financeiro” em vez do código. <b>Objetivo.</b> Um enum confiável.</p><ol><li>Definir record com enum.</li><li>Usar modo JSON com schema.</li><li>Validar o enum; inválido → nova tentativa → fila manual.</li></ol><p><b>Resultado.</b> Categoria válida perto de 100%; o resto vai para revisão humana. <b>Aprendizado.</b> Sempre tenha um destino para o que não validou.</p>'],
  ['Case 2 · POST /perguntas da F1 (projeto real)','<p><b>Contexto.</b> Primeiro endpoint com LLM do projeto. <b>Problema.</b> Modelo de 8B quantizado erra o formato às vezes e pode demorar no cold start. <b>Objetivo.</b> Contrato estável e falhas explícitas.</p><ol><li>Record de saída + BeanOutputConverter.</li><li>Separar indisponível (503) de inválido (502).</li><li>Uma nova tentativa só para inválido.</li><li>Timeouts explícitos e retry do Spring AI desligado.</li><li>Teste de wiring com WireMock provando o pior caso.</li></ol><p><b>Resultado.</b> 49 testes verdes, nenhum dependendo do modelo real. <b>Aprendizado.</b> Defina o pior caso de latência como número, não como impressão.</p>'],
  ['Case 3 · Extração de contratos em lote (hipotético)','<p><b>Contexto.</b> Ler milhares de PDFs de contratos e extrair partes, valores e datas. <b>Problema.</b> Campos ausentes, datas em formatos diversos e custo alto. <b>Restrições.</b> Orçamento, prazo, auditoria.</p><ol><li>Schema estrito por tipo de documento.</li><li>Validação de negócio (datas plausíveis, soma de valores).</li><li>Nova tentativa com a mensagem do erro no prompt.</li><li>Falhou de novo: fila de revisão humana com o motivo.</li><li>Métricas de taxa de validação por modelo e por versão de prompt.</li></ol><p><b>Alternativas.</b> Modelo maior para tudo (caro) ou regex (frágil). <b>Aprendizado.</b> Validação gera dados para melhorar prompt e modelo.</p>']]}]},
 {tipo:'grupo',titulo:'Decisões, números e lições do projeto',blocos:[
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Em vez de','Por quê'],rows:[['Chamada e conversão separadas','um try/catch único','O service sabe o que vale repetir: formato sim, indisponibilidade não.'],['1 nova tentativa para saída inválida','retry ilimitado ou nenhum','Modelos pequenos erram formato às vezes; mais de uma só aumenta latência.'],['max-attempts: 0 no Spring AI','manter o padrão','O padrão efetivo dava 11 chamadas com backoff: minutos.'],['confianca como enum ALTA/MEDIA/BAIXA (ADR 0004)','número de 0 a 1','Modelos pequenos não calibram números; três níveis são estáveis e explicáveis.']]},
  {tipo:'tabela',titulo:'Testes da F1',head:['Item','Valor'],rows:[['Testes','49, 0 falhas'],['LLM real nos testes','nenhum (WireMock)'],['Timeout de leitura','90 s (cobre cold start)'],['Pior caso de 503','90 s']]},
  {tipo:'lista',titulo:'Lições',itens:['O Initializr apontava Spring AI 2.1.0-M1 com Boot 4.2.0, mas já existia a 2.1.0 GA no Maven Central. Confira versões na fonte.','Sem timeout explícito, o RestClient do Ollama esperaria para sempre.','F6b: tools + format json juntos travaram o Ollama; duas fases resolveram.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparação',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['Confiar no JSON do modelo','Parse sem validação de negócio deixa passar enums inventados e valores absurdos.','alto'],['Retry em cascata','Cliente × service × gateway: 3 × 3 × 3 = 27 chamadas.','alto'],['Sem timeout','Uma chamada pendurada segura uma thread e o usuário para sempre.','alto'],['Temperatura alta em extração','Variação desnecessária onde se quer sempre o mesmo formato.','médio'],['Logar o prompt inteiro','Vaza dados do usuário. O projeto loga só o tamanho.','médio'],['Ignorar stop_reason','JSON cortado tratado como bug do modelo.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Schema estrito no servidor','Quase elimina erro de sintaxe','Pode reduzir qualidade em modelos pequenos; nem todo servidor suporta com tools'],['Nova tentativa','Recupera erros esporádicos','Dobra a latência no pior caso'],['Enum de confiança','Estável e explicável','Menos granular']]},
  {tipo:'tabela',titulo:'Formas de obter estrutura',head:['','Só instrução no prompt','Modo JSON','JSON Schema no servidor','Tool calling (strict)'],rows:[['Sintaxe garantida','Não','Sim','Sim','Sim (argumentos)'],['Campos garantidos','Não','Não','Sim','Sim'],['Validação de negócio','Necessária','Necessária','Necessária','Necessária'],['Uso no projeto','—','F1, F2','juiz das evals','F6b']]}]},
 {tipo:'grupo',titulo:'Quiz, prática e modos',blocos:[
  {tipo:'revelar',titulo:'Quiz do lab anterior',itens:QUIZ.map(r=>({q:r[0],partes:[['Resposta.',r[1][r[2]]],['Por quê.',r[3],'mid']]}))},
  {tipo:'revelar',titulo:'Arquiteto',itens:[{q:'Desenhe o tratamento de erro de um endpoint que extrai CPF e valor de um texto. Quando repetir? Quando devolver erro?',partes:[['Uma resposta possível.','Transporte (timeout, 5xx): sem retry no service, 503. Formato inválido: 1 nova tentativa, talvez com a mensagem de erro no prompt, depois 502. Valor de negócio inválido (CPF com dígito errado): não repetir; devolver 422 ou pedir o dado ao usuário.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: mostre token a token como o modelo gera {"confianca":"MEDIA"} com format json restringindo os tokens possíveis.','Falhas: simule o Ollama respondendo depois de 120 s com o retry padrão do Spring AI e mostre a linha do tempo.','Arquiteto: projete o contrato de saída de um extrator de documentos com níveis de confiança por campo.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Tokens · softmax e sampling · JSON'],['Dependentes','Modo JSON e schema · converter · validação no domínio'],['Avançados','Retry seletivo · orçamento de latência · constrained decoding · function calling strict'],['Labs relacionados','LLM por dentro · Prompt e contexto · Evals · RAG']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Token','Unidade de texto que o modelo lê e gera.'],['Logit','Pontuação bruta de um token antes do softmax.'],['Greedy','Escolher sempre o token mais provável.'],['Nucleus sampling','Top-p.'],['Constrained decoding','Restringir, a cada passo, os tokens permitidos por uma gramática.'],['ProblemDetail','Formato padrão de erro HTTP (RFC 9457) suportado pelo Spring.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.spring.io/spring-ai/reference/api/structured-output-converter.html">Spring AI — Structured Output Converter</a>','<a href="https://docs.ollama.com/capabilities/structured-outputs">Ollama — Structured outputs</a>','<a href="https://docs.ollama.com/api/chat">Ollama — API /api/chat</a>','<a href="https://platform.claude.com/docs/en/build-with-claude/structured-outputs">Anthropic — Structured outputs</a> (consultado em dez/2026)','<a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457 — Problem Details</a>']}]
};

/* ---------- Lab livre: bancadas do lab anterior ---------- */
window.TEMA.labExtra=function(box,{el,H,codeBlock}){
 const rng=(lab,min,max,step,v,fmt,on)=>{const val=el('b',null,fmt(v));const i=el('input',{type:'range',min,max,step,value:v,style:'width:100%','aria-label':lab});i.addEventListener('input',()=>{val.textContent=fmt(+i.value);on(+i.value)});return el('label',{class:'stack'},el('span',null,lab+' ',val),i)};
 /* bancada 1: sampling */
 const toks=[['MEDIA',3.1],['ALTA',2.6],['BAIXA',1.9],['MÉDIA',1.2],['média',.6],['"',.2],['Talvez',-.4],['100%',-1.2]];let T=.8,K=8,Pp=1,seed=11;
 const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 const bars=el('div',{class:'stack'}),samples=el('div',{class:'row'});
 const dist=()=>{const mx0=Math.max(...toks.map(x=>x[1]));const z=toks.map(([t,l])=>[t,T===0?(l===mx0?1e9:-1e9):l/T]);const mx=Math.max(...z.map(x=>x[1]));let e=z.map(([t,l])=>[t,Math.exp(l-mx)]);const s=e.reduce((a,b)=>a+b[1],0);e=e.map(([t,v])=>[t,v/s]);
  const so=[...e].sort((a,b)=>b[1]-a[1]),keep=new Set();let acc=0;so.forEach(([t,p],i)=>{if(i<K&&(acc<Pp||i===0)){keep.add(t);acc+=p}});const s2=e.filter(x=>keep.has(x[0])).reduce((a,b)=>a+b[1],0);return e.map(([t,p])=>[t,p,keep.has(t)?p/s2:0])};
 const draw=()=>{bars.replaceChildren(...dist().map(([t,,q])=>el('div',null,el('div',{style:'display:flex;justify-content:space-between;font-size:14px'},el('code',null,t),el('b',null,Math.round(q*100)+'%')),el('div',{style:'height:10px;border-radius:6px;background:var(--s2)'},el('div',{style:`height:100%;width:${q*100}%;border-radius:6px;background:var(--${['MEDIA','ALTA','BAIXA'].includes(t)?'blue':'red'})`})))));samples.replaceChildren()};
 const sample=()=>{const d=dist(),out=[];for(let i=0;i<20;i++){let r=rnd(),a=0,pick=d.find(x=>x[2]>0)[0];for(const [t,,q] of d){a+=q;if(r<=a&&q>0){pick=t;break}}out.push(pick)}
  const bad=out.filter(t=>!['MEDIA','ALTA','BAIXA'].includes(t)).length;samples.replaceChildren(...out.map(t=>el('span',{class:'chip '+(['MEDIA','ALTA','BAIXA'].includes(t)?'ok':'fail')},t)),H('p','muted',`${bad} de 20 seriam rejeitados pelo enum Confianca (sem schema).`))};
 box.append(H('h3',null,'Bancada 1 · próximo token depois de "confianca": "'),H('p','muted','Simulação: logits inventados; a matemática (softmax, top-k, top-p) é a real. Com JSON Schema, só MEDIA, ALTA e BAIXA seriam tokens permitidos.'),
  rng('Temperatura',0,2,.1,T,v=>v.toFixed(1),v=>{T=v;draw()}),rng('Top-k',1,8,1,K,String,v=>{K=v;draw()}),rng('Top-p',.1,1,.05,Pp,v=>v.toFixed(2),v=>{Pp=v;draw()}),bars,
  el('button',{class:'seg',on:{click:sample}},'Sortear 20 respostas'),samples);draw();
 /* bancada 2: validação */
 const ex={'válida':'{"resposta":"O prazo máximo é de 108 parcelas.","confianca":"MEDIA","foraDeEscopo":false}','enum com acento':'{"resposta":"São 108 parcelas.","confianca":"MÉDIA","foraDeEscopo":false}','texto antes do JSON':'Claro! Aqui está:\n{"resposta":"108 parcelas","confianca":"ALTA","foraDeEscopo":false}','campo faltando':'{"resposta":"108 parcelas","foraDeEscopo":false}','resposta vazia':'{"resposta":"","confianca":"BAIXA","foraDeEscopo":false}'};
 const ta=el('textarea',{'aria-label':'Saída bruta do modelo',spellcheck:'false',style:'width:100%;min-height:110px;background:var(--s2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px;font:13px/1.5 JetBrains Mono,monospace'});ta.value=ex['enum com acento'];
 let segunda='ok';const res=el('div',{class:'stack'});
 const validar=txt=>{const st=[];let o;try{o=JSON.parse(txt);st.push(['ok','JSON faz parse'])}catch(e){st.push(['fail','convert(): não é JSON ('+String(e.message).split('\n')[0].slice(0,60)+')']);return {ok:false,st}}
  for(const f of ['resposta','confianca','foraDeEscopo'])if(!(f in o)){st.push(['fail','campo obrigatório ausente: '+f]);return {ok:false,st}}st.push(['ok','campos obrigatórios presentes']);
  if(!['ALTA','MEDIA','BAIXA'].includes(o.confianca)){st.push(['fail',`Confianca.valueOf("${o.confianca}") falhou`]);return {ok:false,st}}st.push(['ok','enum Confianca válido']);
  if(typeof o.resposta!=='string'||!o.resposta.trim()){st.push(['fail','new Resposta(): texto vazio']);return {ok:false,st}}st.push(['ok','new Resposta() construída']);return {ok:true,st}};
 const run=()=>{const a=validar(ta.value),rows=[H('p','kicker','Tentativa 1'),...a.st.map(([s,t])=>el('p',null,el('span',{class:'chip '+s},s==='ok'?'PASSOU':'REPROVOU'),' '+t))];let fin;
  if(a.ok)fin=['200 OK','','Resposta entregue ao controller.'];
  else{rows.push(H('p','kicker','RespostaInvalidaDoModeloException → nova tentativa (só 1)'));
   if(segunda==='ok'){rows.push(el('p',null,el('span',{class:'chip ok'},'PASSOU'),' segunda geração veio no formato'));fin=['200 OK','','Recuperado na segunda tentativa; a métrica assistente.llm.falhas{tipo=saida_invalida} registra.']}
   else{rows.push(el('p',null,el('span',{class:'chip fail'},'REPROVOU'),' segunda geração também inválida'));fin=['502 Bad Gateway','warn','ProblemDetail: o modelo respondeu, mas fora do contrato.']}}
  res.replaceChildren(...rows,H('div','callout '+fin[1],'<b>'+fin[0]+'</b> · '+fin[2]))};
 ta.addEventListener('input',run);
 const segs=(opts,cur,on)=>{const w=el('div',{class:'row'});opts.forEach(([v,l])=>{const b=el('button',{class:'seg'+(v===cur?' on':''),on:{click:()=>{w.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');on(v)}}},l);w.append(b)});return w};
 box.append(H('h3',null,'Bancada 2 · pipeline de validação (lógica real)'),segs(Object.keys(ex).map(k=>[k,k]),'enum com acento',v=>{ta.value=ex[v];run()}),ta,
  H('p','kicker','Se houver nova tentativa, ela…'),segs([['ok','vem válida'],['falha','falha de novo']],'ok',v=>{segunda=v;run()}),res);run()};
})();
