/* Tema: Function calling em Java — o laço de tool use visto de baixo, sem framework (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- simulação do palco ----------
 Um app de carteira fictício recebe pedidos em linguagem natural. Seu código Java conduz o laço:
 chama o modelo com as ferramentas declaradas, recebe blocos tool_use, valida, executa e devolve tool_result,
 até o modelo responder com texto (stop_reason "end_turn"). O "modelo" aqui é um roteiro determinístico:
 ele erra argumentos numa taxa fixa, escolhe a ferramenta errada quando as descrições são vagas
 e insiste quando recebe erro. Até 3 conversas rodam ao mesmo tempo. */
const NO={saldo:'saldo',cambio:'cambio',transf:'transf'};
const NOME={saldo:'consultar_saldo',cambio:'cotar_cambio',transf:'transferir'};
const PED=['Qual é o meu saldo?','Meu saldo cobre US$ 100 em compras?','Transfira R$ 1.200 para a conta 4471.','Quanto sai mandar US$ 50 para fora? Só quero saber.'];
const ERRV={saldo:'conta: campo desconhecido',cambio:'moeda: deve ser um de [USD, EUR]',transf:'valor: esperado number, veio string'};
function args(t,pd,bad){
 if(t==='saldo')return bad?'{"conta":"4471"}':'{}';
 if(t==='cambio'){const v=pd.tipo===3?50:100;return bad?`{"moeda":"dólar","valor":${v}}`:`{"moeda":"USD","valor":${v}}`}
 if(pd.tipo===3)return bad?'{"contaDestino":"EXTERIOR","valor":"50"}':'{"contaDestino":"EXTERIOR","valor":50}';
 return bad?'{"contaDestino":"4471","valor":"1.200"}':'{"contaDestino":"4471","valor":1200}'}
/* o que o modelo simulado pede nesta volta (null = responde com texto) */
function decide(P,pd){const c=P.cfg,f=pd.feito;
 switch(pd.tipo){
  case 0:return f.saldo?null:['saldo'];
  case 1:{const l=[];if(!f.saldo)l.push('saldo');if(!f.cambio)l.push('cambio');return l.length?l:null}
  case 2:return f.transf?null:['transf'];
  default:if(f.transf)return null;
   if(!c.descBoa&&!pd.recusado)return ['transf'];
   return f.cambio?null:['cambio']}}
function novo(P){const s=P.s;const pd={id:++s.n,tipo:(s.n-1)%4,iter:0,feito:{},corrigir:{},corr:{},tr:[],ruim:false,timeout:false,debitado:false,recusado:false};
 s.ativos++;pd.tr.push('→ user: "'+PED[pd.tipo]+'"');P.log('pedido-novo',{id:pd.id,tipo:pd.tipo});
 P.send('user','loop','ok',()=>volta(P,pd))}
function volta(P,pd){const c=P.cfg,s=P.s;
 if(c.teto>0&&pd.iter>=c.teto){pd.tr.push('✂ teto de '+c.teto+' chamadas atingido: o laço para e responde com o que tem');return fim(P,pd,'corte')}
 pd.iter++;if(pd.iter>s.pico)s.pico=pd.iter;P.count('chamadas');
 P.send('loop','model','ok',()=>{
  const lista=decide(P,pd);
  if(!lista){pd.tr.push('← assistant: text (resposta final) · stop_reason "end_turn"');P.send('model','loop',pd.ruim?'fail':'ok',()=>fim(P,pd,pd.ruim?'ruim':'ok'));return}
  const calls=lista.map(t=>{let bad=false;
   if(pd.corrigir[t]){pd.corrigir[t]=false;pd.corr[t]=true}
   else if(c.malformado>0){s.acc+=c.malformado;if(s.acc>=100){s.acc-=100;bad=true}}
   return {t,bad,id:'toolu_'+String(++s.seq).padStart(3,'0'),a:args(t,pd,bad)}});
  pd.tr.push('← assistant: '+calls.map(k=>'tool_use '+NOME[k.t]+' '+k.a+' (id '+k.id+')').join(' + ')+' · stop_reason "tool_use"');
  P.send('model','loop','mid',()=>{let pend=calls.length,pior='ok';
   calls.forEach((k,i)=>exec(P,pd,k,i,r=>{
    if(r==='exc')pior='exc';else if(r==='sem'&&pior!=='exc')pior='sem';
    if(--pend>0)return;
    if(pior==='exc'){pd.tr.push('✗ a exceção subiu pelo laço: o pedido termina em erro 500');fim(P,pd,'falha')}
    else if(pior==='sem'){pd.iter++;P.count('chamadas');pd.tr.push('✗ próxima requisição rejeitada pela API: “tool_use ids were found without tool_result blocks”');P.send('loop','model','fail',()=>fim(P,pd,'falha'))}
    else volta(P,pd)}))})})}
function exec(P,pd,k,i,done){const c=P.cfg,t=k.t;
 const res=(txt,err,kind)=>{pd.tr.push('→ tool_result '+k.id+(err?' (is_error: true)':'')+': '+txt);done(kind||'ok')};
 const falha=(msg,de)=>{P.flash(de,'alert');
  if(c.erroResultado){if(k.bad)pd.corrigir[t]=true;P.send(de==='valid'?'valid':'exec','loop','mid',()=>res(msg,true,'erro'))}
  else{P.log('excecao',{tool:NOME[t],msg});pd.tr.push('✗ '+msg+' (lançada como exceção; nenhum tool_result)');done('exc')}};
 if(i>0&&!c.todos){pd.tr.push('→ (o código só tratou o 1º tool_use; '+k.id+' ficou sem tool_result)');P.flash('loop','alert');done('sem');return}
 if(k.bad&&c.validar){P.send('loop','valid','fail',()=>falha('argumentos inválidos: '+ERRV[t],'valid'));return}
 P.path(['loop','valid','exec'],'ok',()=>{
  const roda=de=>P.send(de,NO[t],'ok',()=>efeito(P,pd,k,res,falha));
  if(t==='transf'&&c.confirmar){const aprova=pd.tipo===2;
   P.send('exec','humano',aprova?'ok':'blocked',()=>{
    if(aprova){roda('humano');return}
    P.count('barradas');pd.recusado=true;P.flash('humano','mid');P.log('humano-recusou',{id:k.id});
    P.send('exec','loop','mid',()=>res('o usuário não autorizou a transferência',true,'erro'))})}
  else roda('exec')})}
function efeito(P,pd,k,res,falha){const c=P.cfg,t=k.t;
 const sucesso=txt=>{pd.feito[t]=true;if(pd.corr[t]){pd.corr[t]=false;P.count('corrigidos')}P.send('exec','loop',pd.ruim?'fail':'ok',()=>res(txt,false))};
 if(t==='saldo'){if(k.bad)return falha('UnrecognizedPropertyException: campo "conta"','saldo');return sucesso('{"saldo": 2500.00}')}
 if(t==='cambio'){if(c.pane===1)return falha('HTTP 503 do serviço de câmbio','cambio');
  if(k.bad)return falha('InvalidFormatException: moeda "dólar"','cambio');return sucesso('{"cotacao": "ilustrativa", "totalBRL": 540.00}')}
 /* transferir: o único efeito */
 if(pd.debitado&&c.chave){P.flash('transf','on');P.log('idempotente',{pedido:pd.id});return sucesso('{"status":"ok","comprovante":"C-'+pd.id+'","repetida":true}')}
 if(pd.debitado){P.count('dup');pd.ruim=true;P.log('debito-duplicado',{pedido:pd.id})}
 pd.debitado=true;
 if(k.bad){P.count('valorErrado');pd.ruim=true;P.log('valor-errado',{pedido:pd.id,valor:'1.200 lido como 1,20'})}
 if(pd.tipo===3){P.count('indevida');pd.ruim=true;P.log('transferencia-indevida',{pedido:pd.id})}
 if(c.pane===2&&!pd.timeout){pd.timeout=true;P.count('timeouts');return falha('timeout lendo a resposta do banco (o débito pode ter acontecido)','transf')}
 return sucesso('{"status":"ok","comprovante":"C-'+pd.id+'"}')}
function fim(P,pd,r){const s=P.s;s.ativos--;P.count('fim');
 if(r==='ok')P.count('ok');else if(r==='falha')P.count('falhas');else if(r==='corte')P.count('cortes');
 const kind=pd.ruim||r==='falha'||r==='ruim'?'fail':r==='corte'?'mid':'ok';
 s.trace=pd.tr.slice();s.ultimo=pd.ruim&&r!=='falha'?'ruim':r;P.win('ped',kind);P.log('pedido-fim',{id:pd.id,r});
 if(r==='falha')P.flash('user','alert');else P.send('loop','user',kind)}
const dinheiro=P=>(P.c.indevida||0)+(P.c.dup||0)+(P.c.valorErrado||0);

const palco={
 nodes:[
  {id:'user',label:'Usuário',x:.1,y:.16},{id:'loop',label:'Laço',x:.36,y:.16},{id:'model',label:'Modelo',x:.62,y:.16},{id:'schema',label:'Tools',x:.88,y:.16},
{id:'valid',label:'Validador',x:.36,y:.5},{id:'exec',label:'Executor',x:.62,y:.5},{id:'humano',label:'Humano',x:.88,y:.5},
  {id:'saldo',label:'Saldo',x:.36,y:.84},{id:'cambio',label:'Câmbio',x:.62,y:.84},{id:'transf',label:'Transferir',x:.88,y:.84}],
 edges:[{from:'user',to:'loop'},{from:'loop',to:'model'},{from:'schema',to:'model',dash:true},{from:'loop',to:'valid'},{from:'valid',to:'exec'},
  {from:'exec',to:'loop'},{from:'exec',to:'saldo'},{from:'exec',to:'cambio'},
  {from:'exec',to:'transf',show:c=>!c.confirmar},{from:'exec',to:'humano',show:c=>c.confirmar},{from:'humano',to:'transf',show:c=>c.confirmar}],
 defaults:{malformado:0,validar:true,erroResultado:true,descBoa:true,confirmar:true,todos:true,teto:6,pane:0,chave:true},
 controls:[
  {type:'range',key:'malformado',label:'Chamadas com argumento torto',min:0,max:50,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'validar',label:'Validar argumentos contra o schema'},
  {type:'toggle',key:'erroResultado',label:'Falha da ferramenta',onTxt:'vira tool_result is_error',offTxt:'lança exceção'},
  {type:'toggle',key:'descBoa',label:'Descrições das tools',onTxt:'claras (quando usar)',offTxt:'vagas'},
  {type:'toggle',key:'confirmar',label:'Humano confirma ferramentas com efeito'},
  {type:'toggle',key:'todos',label:'Vários tool_use na resposta',onTxt:'responde todos',offTxt:'trata só o 1º'},
  {type:'range',key:'teto',label:'Teto de chamadas por pedido',min:0,max:10,fmt:v=>v?String(v):'sem teto'},
  {type:'range',key:'pane',label:'Pane',min:0,max:2,fmt:v=>['nenhuma','câmbio fora (503)','timeout no banco'][v]},
  {type:'toggle',key:'chave',label:'Chave de idempotência em transferir'}],
 presets:[
  {label:'Laço saudável',cfg:{}},
  {label:'Descrições vagas, sem humano',cfg:{descBoa:false,confirmar:false}},
  {label:'Argumentos tortos, sem validar',cfg:{malformado:30,validar:false}},
  {label:'Erro vira exceção',cfg:{malformado:30,erroResultado:false}},
  {label:'Só o 1º tool_use',cfg:{todos:false}},
  {label:'Câmbio fora, sem teto',cfg:{pane:1,teto:0}},
  {label:'Timeout sem chave',cfg:{pane:2,chave:false}}],
 counters:[
  {key:'ok',label:'Resolvidos'},
  {key:'falhas',label:'Pedidos com erro',tone:'fail'},
  {key:'din',label:'Débitos errados',tone:'fail',get:P=>String(dinheiro(P)),dep:['indevida','dup','valorErrado']},
  {key:'corrigidos',label:'Autocorreções',tone:'mid'},
  {key:'barradas',label:'Humano barrou',tone:'mid'},
  {key:'chamadas',label:'Chamadas ao modelo'}],
 windows:[{key:'ped',label:'Últimos pedidos',size:12}],
 legend:[['ok','pedido, resultado ou resposta certa'],['mid','tool_use pendente ou erro devolvido como dado'],['fail','exceção, rejeição da API ou dinheiro errado'],['mute','barrado pelo humano']],
 configNome:'LacoDeFerramentas.java (simulação)',
 init(P){return {n:0,seq:0,acc:0,ativos:0,pico:0,trace:null,ultimo:''}},
 tick(P){P.every('novo',1.2,()=>{if(P.s.ativos<3)novo(P)})},
 paint(P){const c=P.cfg,s=P.s;
  P.node('loop',{st:!c.todos?'alert':c.teto?'on':(s.pico>8?'alert':'mid'),sub:!c.todos?'só 1º tool_use':c.teto?'teto '+c.teto:'sem teto · '+s.pico});
  P.node('model',{st:'on',sub:s.ativos+' conversa'+(s.ativos===1?'':'s')});
  P.node('schema',{st:c.descBoa?'on':'mid',sub:c.descBoa?'descr. claras':'descr. vagas'});
  P.node('valid',{st:c.validar?'on':'off',sub:c.validar?'valida schema':'desligado'});
  P.node('exec',{st:c.erroResultado?'on':'mid',sub:c.erroResultado?'erro vira dado':'erro lança'});
  P.node('humano',{st:c.confirmar?'on':'off',sub:c.confirmar?'aprova efeito':'fora do laço'});
  P.node('saldo',{st:'on',sub:'idempotente'});
  P.node('cambio',{st:c.pane===1?'alert':'on',sub:c.pane===1?'fora (503)':'idempotente'});
  P.node('transf',{st:c.pane===2?'mid':dinheiro(P)?'alert':'on',sub:c.pane===2?'timeout':c.chave?'efeito+chave':'com efeito'});
  P.node('user',{st:s.ultimo==='ok'?'on':s.ultimo==='corte'?'mid':s.ultimo?'alert':'idle',sub:{ok:'resolvido',falha:'pedido com erro',corte:'parcial (teto)',ruim:'débito errado'}[s.ultimo]||'pedido #'+s.n})},
 configText(c){return [
  '// esboço ilustrativo do laço (veja os Passos)',
  'tools = List.of(consultarSaldo, cotarCambio, transferir); // schemas gerados dos records',
  'descricoes = '+(c.descBoa?'"o que faz + QUANDO usar + quando NÃO usar"':'"Câmbio." / "Transferências e envios"')+';',
  'validarArgumentos = '+c.validar+';',
  'falhaDaFerramenta = '+(c.erroResultado?'TOOL_RESULT_IS_ERROR':'LANCA_EXCECAO')+';',
  'confirmarAntes = '+(c.confirmar?'Set.of("transferir")':'Set.of()')+';',
  'responderTodosOsToolUse = '+c.todos+';',
  'maxChamadasPorPedido = '+(c.teto||'Integer.MAX_VALUE // sem teto')+';',
  'transferir.chaveIdempotencia = '+(c.chave?'"pedido-" + idDoPedido':'null')+';',
  '# simulação: '+c.malformado+'% das chamadas com argumento torto; pane: '+['nenhuma','câmbio fora (503)','timeout depois do débito'][c.pane]].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`<b>${P.c.fim||0}</b> pedidos encerrados, <b>${P.c.ok||0}</b> resolvidos, <b>${P.c.chamadas||0}</b> chamadas ao modelo.`);
  if(!c.teto&&s.pico>8)t.push(`Há conversa com <b>${s.pico}</b> voltas e sem teto: o laço não termina e prende a vaga.`);
  if(P.c.cortes)t.push(`<b>${P.c.cortes}</b> pedido(s) cortados pelo teto, com resposta parcial.`);
  if(P.c.indevida)t.push(`<b>${P.c.indevida}</b> transferência(s) feitas para quem só perguntou: descrição vaga e nenhum humano no caminho.`);
  if(P.c.valorErrado)t.push(`<b>${P.c.valorErrado}</b> transferência(s) com valor errado: "1.200" virou R$ 1,20 sem validação.`);
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> débito(s) duplicado(s): o modelo repetiu transferir depois do timeout e não havia chave.`);
  if(P.c.falhas)t.push(`<b>${P.c.falhas}</b> pedido(s) terminaram em erro.`);
  if(P.c.corrigidos)t.push(`<b>${P.c.corrigidos}</b> chamada(s) corrigidas pelo próprio modelo depois de um tool_result com is_error.`);
  if(P.c.barradas)t.push(`<b>${P.c.barradas}</b> transferência(s) barradas pelo humano.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Definição de ferramenta','Objeto com <code>name</code>, <code>description</code> e <code>input_schema</code> (JSON Schema), enviado no campo <code>tools</code> da requisição.','O modelo só vê isso: nome, texto e schema. Ele não vê seu código. A descrição decide <i>quando</i> a ferramenta é escolhida.','Um cardápio: o cliente escolhe pelo nome e pela descrição, não pela receita.','<code>{"name":"transferir","description":"…","input_schema":{"type":"object",…}}</code>'],
 ['Bloco tool_use','Na resposta, um bloco de <code>content</code> com <code>type:"tool_use"</code>, <code>id</code>, <code>name</code> e <code>input</code>. A resposta vem com <code>stop_reason:"tool_use"</code>.','É um pedido, não uma execução. Pode haver vários na mesma resposta (chamadas paralelas). Faça o parse de <code>input</code> como JSON; não compare texto.','Um bilhete: “por favor, rode isto com estes argumentos”.','<code>{"type":"tool_use","id":"toolu_001","name":"cotar_cambio","input":{"moeda":"USD","valor":100}}</code>'],
 ['Bloco tool_result','Bloco que você devolve numa mensagem <code>role:"user"</code>, com <code>tool_use_id</code> igual ao <code>id</code> do pedido e o resultado em <code>content</code>.','Falhou? Devolva mesmo assim, com <code>is_error:true</code> e uma mensagem útil. Vários tool_use: todos os tool_result na mesma mensagem.','A resposta ao bilhete, grampeada com o mesmo número.','<code>{"type":"tool_result","tool_use_id":"toolu_001","is_error":true,"content":"valor: esperado number"}</code>'],
 ['tool_choice','Controla se o modelo pode, deve ou não pode usar ferramentas: <code>auto</code>, <code>any</code>, <code>tool</code> (uma específica) e <code>none</code>.','<code>disable_parallel_tool_use:true</code> limita a uma chamada por resposta. Atenção: alguns modelos recentes rejeitam <code>any</code> e <code>tool</code> (erro 400); aí use <code>auto</code> e diga no prompt qual ferramenta usar.','O garçom que só sugere, o que insiste ou o que não oferece nada.','<code>"tool_choice":{"type":"auto","disable_parallel_tool_use":true}</code>'],
 ['strict: true','Campo na definição da ferramenta que faz a API garantir que <code>input</code> valida contra o schema.','Exige <code>additionalProperties:false</code> e <code>required</code>. Garante forma, não regra de negócio: “valor &gt; 0 e ≤ saldo” continua sendo seu.','Formulário com campos obrigatórios: preenchido, não necessariamente certo.','<code>{"name":"transferir","strict":true,"input_schema":{…,"additionalProperties":false}}</code>'],
 ['Idempotente × com efeito','Consultar saldo ou cotar câmbio pode repetir sem dano. Transferir muda o mundo.','O laço reexecuta coisas: o modelo tenta de novo depois de um erro, você reenvia depois de um timeout. Ferramenta com efeito precisa de confirmação e de chave de idempotência.','Ler o extrato duas vezes × pagar o boleto duas vezes.','<code>Set.of("transferir")</code> exige aprovação; a chave vem do pedido, não do <code>tool_use.id</code>.']];

window.TEMA={
id:'ia-function-calling-java',titulo:'Function calling em Java: o laço de tool use sem framework',curto:'Function calling',alvo:4,
premissa:'Nível assumido: dev Java que já chamou uma API de LLM. Pré-requisitos: labs “MCP e tool calling” (mcp-tools) e “Saída estruturada”. Campos da Messages API da Anthropic (tool_use, tool_result, is_error, tool_choice) conferidos na documentação em dez/2026. O modelo do palco é um roteiro determinístico; app, contas e valores são fictícios e ilustrativos.',
palco,
inicio:{titulo:'O modelo pede. Seu código Java decide, executa e responde.',
 lead:'Function calling é um protocolo de mensagens: você declara ferramentas com nome, descrição e JSON Schema; o modelo devolve um bloco <code>tool_use</code>; seu código valida, executa e devolve um <code>tool_result</code>; o laço se repete até a resposta final. Aqui você monta esse laço à mão, em Java, para saber o que um framework faz por você e onde ele pode falhar.',
 pontos:[['Por que existe','Sem ferramenta, o modelo só tem o que está no texto: inventa saldo, cotação e comprovante. Com ferramenta, ele pede o dado ou a ação, e quem executa é você.'],
  ['O que muda em relação ao lab de MCP','Lá o foco é o protocolo entre cliente e servidor de ferramentas. Aqui é o fio entre seu código e a API: schema gerado de record, validação, is_error, chamadas paralelas, teto e efeitos colaterais.'],
  ['A propriedade a preservar','Nenhum débito errado: nem transferência que o usuário não pediu, nem valor mal interpretado, nem débito duplicado. E todo pedido termina, com resposta completa ou parcial.'],
  ['Onde quebra','Descrição vaga escolhe a ferramenta errada; argumento torto vira valor errado; exceção derruba o pedido; tool_use sem resposta faz a API rejeitar a requisição seguinte; laço sem teto não termina; retry de efeito sem chave debita duas vezes.'],
  ['Premissa','O palco simula o modelo. Modelos reais variam: os mecanismos de defesa são os mesmos, as taxas não.']]},
labIntro:'Mexa nos controles e acompanhe os pedidos. Abaixo, a última conversa encerrada aparece como a API vê: blocos tool_use e tool_result.',
labExtra(box,api){const {P,H,el}=api;const pre=el('pre',{style:'white-space:pre-wrap;word-break:break-word'});
 box.append(H('h3',null,'A última conversa, como a API vê'),H('p','muted','Transcrição simplificada (simulação): cada linha é uma mensagem ou bloco. → vai do seu código para a API; ← volta da API.'),pre);
 let last='';const tm=setInterval(()=>{if(!pre.isConnected){clearInterval(tm);return}const t=((P.s&&P.s.trace)||['(nenhuma conversa encerrada ainda)']).join('\n');if(t!==last){last=t;pre.textContent=t}},700)},

context:[
 {titulo:'Uma volta do laço',cfg:{},texto:'O pedido chega, o laço chama o modelo com as ferramentas. O modelo responde tool_use; o executor roda a ferramenta e o tool_result volta. Quando o modelo responde com texto, o pedido termina.',olhe:'token violeta voltando do Modelo (tool_use pendente) e azul voltando ao Usuário no fim.',foco:['loop','model','exec']},
 {titulo:'Descrição vaga, ferramenta errada',cfg:{descBoa:false,confirmar:false},texto:'“Transferências e envios de dinheiro, inclusive para o exterior.” Quem só perguntou quanto custa mandar US$ 50 recebe uma transferência de verdade. O modelo escolheu pela descrição.',olhe:'Débitos errados subindo a cada quarto pedido.',foco:['schema','transf']},
 {titulo:'Humano no caminho do efeito',cfg:{descBoa:false},texto:'Com confirmação antes de ferramentas com efeito, o pedido indevido é barrado. O tool_result “usuário não autorizou” volta ao modelo, que então usa a cotação. Proteção boa, mas o defeito de origem (descrição) continua gastando chamadas.',olhe:'Humano barrou subindo; nenhum débito errado.',foco:['humano']},
 {titulo:'Argumento torto vira valor errado',cfg:{malformado:30,validar:false},texto:'O modelo manda "valor":"1.200" como string. O Jackson converte para BigDecimal 1.200, ou seja, R$ 1,20. Sem validar contra o schema, a transferência sai com o valor errado e o modelo ainda diz “pronto”.',olhe:'Débitos errados; o Validador está desligado.',foco:['valid','transf']},
 {titulo:'Validação + erro como dado',cfg:{malformado:30},texto:'Com o validador ligado e a falha devolvida como tool_result com is_error, o modelo lê “valor: esperado number” e corrige na volta seguinte. Custa uma chamada a mais; não custa dinheiro.',olhe:'Autocorreções subindo, zero débito errado.',foco:['valid','loop']},
 {titulo:'Serviço fora e laço sem teto',cfg:{pane:1,teto:0},texto:'O câmbio responde 503. O erro volta ao modelo, que tenta de novo, e de novo. Sem teto, as três vagas ficam presas em conversas que não acabam. Com teto, o pedido para e responde com o que tem.',olhe:'Chamadas ao modelo subindo sem novos resolvidos.',foco:['loop','cambio']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p><b>Function calling</b> (ou <b>tool use</b>) é o modelo pedindo para o seu programa executar uma função declarada. O modelo nunca executa nada: ele devolve um bloco estruturado; você decide se roda, roda, e devolve o resultado como mensagem.</p>'],
  ['Pré-requisitos e vizinhos','<p>Faça antes <b>MCP e tool calling</b> (o laço e o protocolo MCP numa visão de sistema) e <b>Saída estruturada</b> (JSON Schema e validação do lado de quem recebe). Depois, <b>Agentes</b> mostra o que acontece quando o laço ganha autonomia. Este lab não usa framework: o objetivo é entender o fio para depois escolher (ou dispensar) um.</p>'],
  ['O que este lab não ensina','<p>MCP, RAG, configuração de frameworks, streaming de argumentos e escolha de modelo. Nenhum preço, limite ou nome de modelo é afirmado aqui.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto e conceitos.</li><li>Passos 1 e 2: o fio em JSON e o schema a partir de record.</li><li>Passos 3 e 4: validar, executar e o laço.</li><li>Cenários e Lab livre.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'O laço em uma tabela',head:['Momento','Quem','O que trafega'],rows:[
  ['1. Requisição','Seu código → API','<code>tools</code> (nome, descrição, input_schema) + <code>messages</code>'],
  ['2. Pedido','API → seu código','<code>content</code> com blocos <code>tool_use</code>; <code>stop_reason:"tool_use"</code>'],
  ['3. Execução','Seu código','validar <code>input</code>, confirmar efeito, executar, capturar erro'],
  ['4. Resultado','Seu código → API','a resposta inteira do modelo como mensagem <code>assistant</code> + uma mensagem <code>user</code> com todos os <code>tool_result</code>'],
  ['5. Fim','API → seu código','texto com <code>stop_reason:"end_turn"</code>; ou o seu teto encerra']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['“O modelo chamou a API do banco”','O modelo devolveu um pedido. Quem chamou foi seu código, com as suas credenciais e as suas regras.'],
  ['strict ou schema garante argumento certo','Garante forma (tipos, campos). Não garante intenção nem regra de negócio: valor dentro do saldo, conta existente, usuário que pediu.'],
  ['Erro da ferramenta é exceção','Para o laço, erro é dado: tool_result com is_error. Exceção só para falha do próprio laço (API fora, bug).'],
  ['tool_use.id serve de chave de idempotência','Não: quando o modelo tenta de novo, vem um tool_use novo, com id novo. A chave precisa vir da intenção (pedido, destino, valor).'],
  ['Paralelo = threads','“Paralelo” é o modelo pedir várias ferramentas na mesma resposta. Executar em threads é decisão sua; devolver tudo numa mensagem é obrigação.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Sem ferramentas (prompt + contexto, ou RAG)','A resposta depende só de texto que você já pode colocar no prompt.','Precisa de dado vivo (saldo) ou de ação (transferir).','Zero laço e zero risco de efeito; o modelo inventa o que não recebeu.'],
   ['Saída estruturada (sem laço)','Você só quer extrair um objeto e o seu código decide o que fazer depois.','O modelo precisa de um resultado intermediário para decidir o próximo passo.','Uma chamada, previsível; nenhuma decisão em várias etapas.'],
   ['Laço manual na API (este lab)','Precisa de aprovação humana, log próprio, execução condicional ou controle total do fio.','Equipe sem tempo para manter validação, teto e testes do laço.','Controle e transparência; você escreve e testa cada defesa.'],
   ['SDK oficial com tool runner, ou framework','Muitas ferramentas, laço padrão, time que prefere convenção.','O fluxo exige aprovação no meio da execução e o runner não deixa interceptar como você precisa.','Menos código; parte das defesas fica no comportamento da biblioteca, que você precisa conhecer e testar.'],
   ['Servidor MCP','As mesmas ferramentas servem a vários clientes ou aplicações.','Uma ferramenta usada por um único serviço.','Reuso e padronização; mais um processo, transporte e superfície de segurança.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Laço sem teto','<p>Uma ferramenta fora do ar e um modelo que insiste geram chamadas sem fim; cada uma reenvia o histórico inteiro. Detecção: chamadas por pedido e duração do pedido. Recuperação: teto por pedido, resposta parcial honesta e alerta.</p>'],
   ['Retry de efeito','<p>Timeout depois do débito: o erro volta ao modelo, que pede transferir de novo. Sem chave de idempotência, debita duas vezes. A chave vem da intenção (pedido), e o banco precisa guardá-la. Detecção: conciliação de débitos por pedido (veja o lab Idempotência).</p>'],
   ['Ferramenta errada','<p>Descrição vaga ou ferramentas parecidas fazem o modelo escolher errado. Detecção: log de qual tool cada tipo de pedido usou, e evals com perguntas que <i>não</i> devem disparar a ferramenta com efeito.</p>'],
   ['Custo operacional','<p>Cada volta é uma chamada ao modelo com o histórico inteiro, mais as definições das ferramentas. tool_result grande (uma tabela inteira) pesa em todas as voltas seguintes: devolva só o necessário. Monitore chamadas por pedido, taxa de is_error por ferramenta e cortes pelo teto.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual abordagem preserva a propriedade exigida com menos custo?',itens:[
   ['Classificar e-mails de suporte em 5 categorias','Saída estruturada, sem laço','Não há ação nem dado externo; um objeto basta.'],
   ['Assistente que transfere dinheiro com confirmação do cliente no meio','Laço manual (ou runner que permita interceptar)','A aprovação precisa acontecer entre o tool_use e a execução.'],
   ['Dez times expõem as mesmas ferramentas internas a vários assistentes','Servidor MCP','Reuso entre clientes justifica o processo a mais.'],
   ['Responder perguntas sobre um manual de 30 páginas que muda pouco','Sem ferramentas (contexto ou RAG)','Dado estático; ferramenta só adicionaria voltas.']]}]}],

passosCfg:{malformado:30},
passos:[
 {titulo:'O fio em JSON: uma volta completa',intro:'O que trafega entre seu código e a API (POST /v1/messages). Formato conferido na documentação da Anthropic; valores fictícios.',passos:[
  {t:'1. Requisição com tools',d:'Você manda as ferramentas e a mensagem do usuário. O modelo vê só nome, descrição e schema.',code:`{
  "model": "<id do modelo>",
  "max_tokens": 1024,
  "tools": [{
    "name": "transferir",
    "description": "Move dinheiro de verdade. Use SÓ quando o usuário pedir para enviar. Para perguntas de valor, use cotar_cambio.",
    "input_schema": {
      "type": "object",
      "properties": {
        "contaDestino": {"type": "string"},
        "valor": {"type": "number", "description": "Reais, ex.: 1200.50"}
      },
      "required": ["contaDestino", "valor"]
    }
  }],
  "messages": [{"role": "user", "content": "Transfira R$ 1.200 para a conta 4471."}]
}`,foco:['schema','model'],caminho:['user','loop','model']},
  {t:'2. Resposta: um pedido, não uma execução',d:'stop_reason "tool_use" e um bloco tool_use com id, name e input. Aqui o modelo mandou o valor como string.',code:`{
  "stop_reason": "tool_use",
  "content": [
    {"type": "text", "text": "Vou fazer a transferência."},
    {"type": "tool_use", "id": "toolu_001", "name": "transferir",
     "input": {"contaDestino": "4471", "valor": "1.200"}}
  ]
}`,foco:['model','loop'],tipo:'mid'},
  {t:'3. Devolva o erro como dado',d:'Primeiro a resposta do modelo inteira como mensagem assistant; depois uma mensagem user com o tool_result, mesmo id, is_error e uma mensagem que ajude a corrigir.',code:`{"role": "assistant", "content": [ ...o content inteiro da resposta 2... ]},
{"role": "user", "content": [
  {"type": "tool_result", "tool_use_id": "toolu_001", "is_error": true,
   "content": "argumentos inválidos: valor: esperado number, veio string"}
]}`,foco:['valid','loop'],caminho:['loop','valid','loop'],tipo:'mid'},
  {t:'4. O modelo corrige e o laço termina',d:'Nova volta: tool_use com "valor": 1200; você executa e devolve o comprovante; o modelo responde com texto e stop_reason "end_turn".',code:`← {"type":"tool_use","id":"toolu_002","name":"transferir","input":{"contaDestino":"4471","valor":1200}}
→ {"type":"tool_result","tool_use_id":"toolu_002","content":"{\\"status\\":\\"ok\\",\\"comprovante\\":\\"C-7\\"}"}
← {"type":"text","text":"Pronto: R$ 1.200,00 para a conta 4471, comprovante C-7."}  stop_reason "end_turn"`,foco:['exec','transf','user'],caminho:['loop','valid','exec','humano','transf']}]},
 {titulo:'Do record ao JSON Schema',intro:'Código Java 21 com Jackson, compilado e executado para conferir a saída. A anotação @Desc é sua; bibliotecas geradoras de schema existem, mas aqui o objetivo é ver o mapeamento.',passos:[
  {t:'O record é o contrato',d:'Um record por ferramenta; os componentes viram as propriedades do schema. BigDecimal para dinheiro.',code:`@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.RECORD_COMPONENT)
@interface Desc { String value(); }

record Transferir(
    @Desc("Conta de destino, só dígitos") String contaDestino,
    @Desc("Valor em reais, maior que zero") BigDecimal valor) {}`,foco:['schema']},
  {t:'Gerar o schema por reflexão',d:'Class.getRecordComponents() devolve nome, tipo e anotações de cada componente, na ordem da declaração.',code:`static final ObjectMapper M = new ObjectMapper();

static ObjectNode schemaDe(Class<? extends Record> tipo) {
  ObjectNode s = M.createObjectNode().put("type", "object");
  ObjectNode props = s.putObject("properties");
  ArrayNode req = s.putArray("required");
  for (RecordComponent rc : tipo.getRecordComponents()) {
    ObjectNode p = tipoJson(rc.getType());
    Desc d = rc.getAnnotation(Desc.class);
    if (d != null) p.put("description", d.value());
    props.set(rc.getName(), p);
    req.add(rc.getName());
  }
  return s.put("additionalProperties", false);
}

static ObjectNode tipoJson(Class<?> t) {
  ObjectNode n = M.createObjectNode();
  if (t == String.class) return n.put("type", "string");
  if (t == BigDecimal.class || t == double.class) return n.put("type", "number");
  if (t == int.class || t == long.class) return n.put("type", "integer");
  if (t == boolean.class) return n.put("type", "boolean");
  throw new IllegalArgumentException("tipo não mapeado: " + t);
}`,foco:['schema','model']},
  {t:'Saída',d:'É isso que vai em input_schema. Tipo não mapeado falha no startup, não em produção.',code:`{
  "type" : "object",
  "properties" : {
    "contaDestino" : { "type" : "string", "description" : "Conta de destino, só dígitos" },
    "valor" : { "type" : "number", "description" : "Valor em reais, maior que zero" }
  },
  "required" : [ "contaDestino", "valor" ],
  "additionalProperties" : false
}`},
  {t:'A descrição da ferramenta é prompt',d:'O schema diz a forma; a descrição diz quando usar. Escreva o gatilho e o anti-gatilho.',code:`- "Transferências e envios de dinheiro, inclusive para o exterior."
+ "Move dinheiro de verdade. Use SÓ quando o usuário pedir explicitamente para enviar.
+  Para perguntas de valor ou tarifa, use cotar_cambio."`,cfg:{descBoa:false},foco:['schema','transf'],tipo:'fail'}]},
 {titulo:'Validar e executar sem lançar',intro:'Validador mínimo (conferido com Java 21 + Jackson) e o executor que transforma toda falha em tool_result. O executor é um esboço: Ferramenta e Aprovador são interfaces suas.',passos:[
  {t:'Validar a forma',d:'Campo obrigatório ausente, campo desconhecido e tipo errado. Sem isso, o Jackson converte "1.200" (string) em BigDecimal 1.200: R$ 1,20.',code:`static List<String> validar(JsonNode schema, JsonNode input) {
  List<String> erros = new ArrayList<>();
  if (input == null || !input.isObject()) return List.of("input deve ser um objeto JSON");
  JsonNode props = schema.get("properties");
  for (JsonNode r : schema.get("required"))
    if (!input.has(r.asText())) erros.add(r.asText() + ": obrigatório");
  input.fieldNames().forEachRemaining(campo -> {
    JsonNode p = props.get(campo);
    if (p == null) { erros.add(campo + ": campo desconhecido"); return; }
    JsonNode v = input.get(campo);
    boolean ok = switch (p.get("type").asText()) {
      case "string" -> v.isTextual();
      case "number" -> v.isNumber();
      case "integer" -> v.isIntegralNumber();
      case "boolean" -> v.isBoolean();
      default -> false;
    };
    if (!ok) erros.add(campo + ": esperado " + p.get("type").asText() + ", veio " + v);
  });
  return erros;
}`,cfg:{validar:true},foco:['valid']},
  {t:'Depois da forma, a regra',d:'Com o input válido, converta para o record e aplique regra de negócio (valor > 0, limite, conta existente). Isso nenhum schema faz por você.',code:`Transferir t = M.treeToValue(input, Transferir.class);
if (t.valor().signum() <= 0) return erro(id, "valor deve ser maior que zero");`,foco:['valid','exec']},
  {t:'Executor: toda falha vira tool_result',d:'Ferramenta desconhecida, argumento inválido, recusa do humano e exceção da ferramenta voltam ao modelo como dado. Esboço.',code:`ObjectNode executar(JsonNode bloco) {               // bloco tool_use
  String id = bloco.get("id").asText(), nome = bloco.get("name").asText();
  try {
    Ferramenta f = ferramentas.get(nome);
    if (f == null) return erro(id, "ferramenta desconhecida: " + nome);
    List<String> erros = validar(f.schema(), bloco.get("input"));
    if (!erros.isEmpty()) return erro(id, "argumentos inválidos: " + String.join("; ", erros));
    if (f.temEfeito() && !aprovador.aprova(nome, bloco.get("input")))
      return erro(id, "o usuário não autorizou " + nome);
    return M.createObjectNode().put("type", "tool_result")
        .put("tool_use_id", id).put("content", f.executar(bloco.get("input")));
  } catch (Exception e) {
    return erro(id, "falha em " + nome + ": " + e.getMessage());
  }
}

ObjectNode erro(String id, String msg) {
  return M.createObjectNode().put("type", "tool_result").put("tool_use_id", id)
      .put("is_error", true).put("content", msg);
}`,cfg:{erroResultado:true},foco:['exec','humano']},
  {t:'Efeito com chave de idempotência',d:'A chave vem da intenção, não do tool_use.id (o retry do modelo traz id novo). O banco guarda a chave e devolve o resultado original na repetição.',code:`String chave = "pedido-" + idDoPedido + ":" + t.contaDestino() + ":" + t.valor();
return banco.transferir(t.contaDestino(), t.valor(), chave);  // esboço: o banco deduplica pela chave`,cfg:{pane:2},foco:['transf']}]},
 {titulo:'O laço: teto e chamadas paralelas',intro:'Esboço com HttpClient (JDK 11+) e Jackson. Para produção, o SDK Java oficial da Anthropic cuida de transporte, retries e tipos; aqui o objetivo é ver o fio.',passos:[
  {t:'Uma chamada à API (esboço)',d:'POST /v1/messages com os cabeçalhos da documentação. A versão da API e o id do modelo ficam em configuração.',code:`HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.anthropic.com/v1/messages"))
    .header("x-api-key", System.getenv("ANTHROPIC_API_KEY"))
    .header("anthropic-version", VERSAO_API)
    .header("content-type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString(M.writeValueAsString(corpo)))
    .build();
JsonNode resp = M.readTree(http.send(req, HttpResponse.BodyHandlers.ofString()).body());`,foco:['loop','model']},
  {t:'O laço com teto (esboço)',d:'O for é o teto. stop_reason diferente de "tool_use" encerra. A resposta inteira volta como assistant; todos os tool_result vão numa única mensagem user.',code:`for (int volta = 0; volta < MAX_CHAMADAS; volta++) {
  JsonNode resp = chamarApi(mensagens, tools);
  mensagens.add(M.createObjectNode().put("role", "assistant").set("content", resp.get("content")));
  String stop = resp.get("stop_reason").asText();
  if (!"tool_use".equals(stop)) return texto(resp);   // end_turn; trate max_tokens à parte
  List<JsonNode> pedidos = new ArrayList<>();
  for (JsonNode b : resp.get("content"))
    if ("tool_use".equals(b.get("type").asText())) pedidos.add(b);   // TODOS, não só o primeiro
  ArrayNode resultados = executarTodos(pedidos);
  mensagens.add(M.createObjectNode().put("role", "user").set("content", resultados));
}
return "Não consegui concluir agora. Consegui: " + resumoParcial(mensagens);`,cfg:{teto:6,todos:true},foco:['loop']},
  {t:'Executar em paralelo, responder junto',d:'Ferramentas idempotentes podem rodar em threads virtuais (Java 21). A ordem dos resultados acompanha a dos pedidos.',code:`ArrayNode executarTodos(List<JsonNode> pedidos) throws Exception {
  ArrayNode out = M.createArrayNode();
  try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
    List<Future<ObjectNode>> fs = new ArrayList<>();
    for (JsonNode p : pedidos) fs.add(ex.submit(() -> executar(p)));
    for (Future<ObjectNode> f : fs) out.add(f.get());
  }
  return out;
}`,foco:['exec','saldo','cambio'],caminho:['exec','cambio']},
  {t:'O bug do primeiro bloco',d:'Tratar só o primeiro tool_use deixa os outros sem resposta, e a próxima requisição é rejeitada.',code:`- JsonNode b = StreamSupport.stream(resp.get("content").spliterator(), false)
-     .filter(x -> "tool_use".equals(x.get("type").asText())).findFirst().orElseThrow();
+ // percorra todos os blocos tool_use e devolva um tool_result para cada id`,cfg:{todos:false},foco:['loop'],tipo:'fail'}]}],

cenarios:[
 Q('Descrições vagas e nenhum humano no caminho. O usuário pergunta “quanto sai mandar US$ 50 para fora? Só quero saber”. O que acontece?',['O modelo cota o câmbio','O modelo chama transferir e o dinheiro sai','A API bloqueia a chamada'],1,'O modelo escolhe pela descrição. “Transferências e envios, inclusive para o exterior” casa com a pergunta. A API não sabe o que é efeito: quem executa é seu código.',{titulo:'Ferramenta errada',situacao:'Descrições vagas; confirmação desligada.',skill:'schema',setup:{descBoa:false,confirmar:false},rotulo:'descrições vagas',ate:P=>(P.c.indevida||0)>=1,tempo:30,resultado:P=>`${P.c.indevida||0} transferência(s) indevida(s); ${P.c.ok||0} resolvidos.`,erros:['Achar que a API sabe quais ferramentas são perigosas.','Corrigir só com confirmação e manter a descrição ruim.']}),
 Q('30% das chamadas chegam com argumento torto e o validador está desligado. O pedido de R$ 1.200 chega com "valor":"1.200". O que acontece?',['Jackson lança exceção e nada é transferido','Jackson converte para 1.200 (R$ 1,20) e a transferência sai errada','O modelo percebe e corrige sozinho'],1,'Por padrão, o Jackson aceita string numérica para BigDecimal. "1.200" vira 1,2. Sem validar o tipo contra o schema, o erro só aparece no extrato.',{titulo:'Sem validação',situacao:'Validador desligado.',skill:'validacao',setup:{malformado:30,validar:false},rotulo:'sem validação',ate:P=>(P.c.valorErrado||0)>=1,tempo:40,resultado:P=>`${P.c.valorErrado||0} transferência(s) com valor errado.`,erros:['Confiar que o modelo sempre respeita o schema.','Validar só o que a ferramenta de leitura recebe.']}),
 Q('Validador ligado, mas falha vira exceção em vez de tool_result. O que o usuário vê quando o argumento vem torto?',['O modelo corrige','Erro 500 e o pedido acaba','A chamada é ignorada e o laço segue'],1,'A exceção sobe pelo laço; o modelo nunca fica sabendo do erro e não tem chance de corrigir.',{titulo:'Erro vira exceção',situacao:'Falha lança exceção.',skill:'erros',setup:{malformado:30,erroResultado:false},rotulo:'exceção',ate:P=>(P.c.falhas||0)>=2,tempo:30,resultado:P=>`${P.c.falhas||0} pedido(s) com erro; ${P.c.corrigidos||0} autocorreções.`,erros:['Tratar validação como erro de programação.','Engolir o erro e devolver resultado vazio.']}),
 Q('O modelo pede consultar_saldo e cotar_cambio na mesma resposta. Seu código trata só o primeiro tool_use. O que acontece?',['Funciona, só fica mais lento','A próxima requisição é rejeitada pela API','O modelo pede o segundo de novo'],1,'Cada tool_use precisa de um tool_result correspondente na mensagem seguinte. Faltando um, a API rejeita.',{titulo:'Só o 1º tool_use',situacao:'Chamadas paralelas e código que pega o primeiro bloco.',skill:'paralelo',setup:{todos:false},rotulo:'só o 1º',ate:P=>(P.c.falhas||0)>=1,tempo:25,resultado:P=>`${P.c.falhas||0} pedido(s) rejeitados; ${P.c.ok||0} resolvidos.`,erros:['Usar findFirst() no content.','Mandar os tool_result em mensagens separadas.']}),
 Q('O serviço de câmbio está fora (503) e não há teto de chamadas. O que acontece com o sistema?',['Os pedidos de câmbio falham rápido','Conversas não terminam e as vagas ficam presas','O modelo desiste na segunda tentativa'],1,'O erro volta como dado, o modelo simulado tenta de novo e nada encerra o laço. Modelos reais costumam desistir, mas nada garante: o teto é seu.',{titulo:'Laço sem teto',situacao:'Câmbio fora; teto desligado.',skill:'teto',setup:{pane:1,teto:0},rotulo:'sem teto',ate:P=>(P.c.chamadas||0)>=18,tempo:45,resultado:P=>`${P.c.chamadas||0} chamadas, ${P.c.fim||0} pedidos encerrados, pico de ${P.s.pico} voltas.`,erros:['Confiar que o modelo vai parar.','Colocar o teto no cliente HTTP (timeout) em vez de no laço.']}),
 Q('Timeout depois do débito, erro devolvido ao modelo e sem chave de idempotência. O que acontece?',['Nada: o modelo sabe que já transferiu','O modelo chama transferir de novo e debita duas vezes','O banco recusa a segunda'],1,'O modelo só sabe o que o tool_result disse: “timeout”. Ele tenta de novo. Sem chave, o banco não tem como saber que é a mesma intenção.',{titulo:'Retry de efeito',situacao:'Timeout no banco; sem chave.',skill:'retry',setup:{pane:2,chave:false},rotulo:'timeout',ate:P=>(P.c.dup||0)>=1,tempo:30,resultado:P=>`${P.c.dup||0} débito(s) duplicado(s) em ${P.c.timeouts||0} timeout(s).`,erros:['Usar tool_use.id como chave.','Desligar o retry e deixar o usuário sem resposta.']}),
 Q('Para economizar, o time pôs teto de 2 chamadas por pedido, com 30% de argumentos tortos. Efeito?',['Nenhum: 2 chamadas bastam','Pedidos legítimos que precisavam corrigir um argumento são cortados','Os argumentos tortos somem'],1,'Uma correção custa uma volta. Teto baixo demais troca custo por respostas parciais. Meça chamadas por pedido antes de escolher o número.',{titulo:'Teto apertado',situacao:'Teto 2; 30% de argumentos tortos.',skill:'teto',setup:{teto:2,malformado:30},rotulo:'teto 2',ate:P=>(P.c.cortes||0)>=2,tempo:35,resultado:P=>`${P.c.cortes||0} pedido(s) cortados; ${P.c.ok||0} resolvidos.`,erros:['Escolher o teto por intuição.','Achar que teto baixo só corta laços ruins.']})],

skills:[
 {id:'schema',nome:'Schema e descrições: a escolha da ferramenta',curto:'Descrições',
  main:Q('Com descrições vagas e confirmação ligada, o que o palco mostra nas perguntas de cotação?',['Nada muda','O modelo tenta transferir, o humano barra e só então ele cota','O modelo cota direto'],1,'A defesa segura o efeito, mas o defeito está na descrição: cada pergunta gasta voltas e incomoda o humano.',{setup:{descBoa:false},rotulo:'descrições vagas',ate:P=>(P.c.barradas||0)>=1,tempo:30,resultado:P=>`${P.c.barradas||0} barrada(s); ${P.c.chamadas||0} chamadas.`}),
  nar:Q('O que o modelo usa para decidir qual ferramenta chamar?',['O código Java da ferramenta','Nome, descrição e schema enviados em tools','O histórico de execuções'],1,'Ele não vê seu código.'),
  devil:Q('Então basta uma descrição bem longa com tudo sobre a ferramenta, certo?',['Certo','Não: precisa dizer quando usar e quando não usar, e as ferramentas parecidas precisam se diferenciar','Não: descrição não importa'],1,'Gatilho e anti-gatilho, não manual.'),
  explica:'O modelo escolhe a ferramenta pelo <b>nome</b>, pela <b>descrição</b> e pelo <b>schema</b>. Descrição boa diz o que faz, <b>quando usar</b> e <b>quando não usar</b>, e separa ferramentas vizinhas (“para perguntas de valor, use cotar_cambio”). O schema gerado do record garante forma; a descrição orienta a escolha.',
  reteste:Q('Duas ferramentas, buscar_cliente e consultar_cliente, com descrições parecidas. Melhor ação?',['Deixar o modelo descobrir','Unificar ou diferenciar com gatilhos explícitos e testar com evals','Aumentar o max_tokens'],1,'Ambiguidade vira escolha errada.'),
  tarefa:{texto:'Com a confirmação ligada, resolva <b>8 pedidos</b> sem nenhuma transferência barrada pelo humano e sem débito errado: a ferramenta certa tem de ser escolhida na primeira.',setup:{descBoa:false},check:P=>(P.c.ok||0)>=8&&!(P.c.barradas)&&!dinheiro(P),dica:'O humano está fazendo o trabalho que outra parte da definição deveria fazer. Reinicie o palco depois de ajustar.',ok:'A escolha certa nasceu da descrição; a confirmação fica como segunda linha.'}},
 {id:'validacao',nome:'Validar argumentos antes de executar',curto:'Validação',
  main:Q('Sem validação, "valor":"1.200" chega a transferir. Qual o resultado?',['Exceção','R$ 1,20 transferidos','R$ 1.200 transferidos'],1,'Coerção de string para BigDecimal.',{setup:{malformado:30,validar:false},rotulo:'sem validação',ate:P=>(P.c.valorErrado||0)>=1,tempo:40,resultado:P=>`${P.c.valorErrado||0} valor(es) errado(s).`}),
  nar:Q('O que o validador confere antes de executar?',['Se o modelo está de bom humor','Campos obrigatórios, campos desconhecidos e tipos do schema','Só se o JSON é parseável'],1,'Forma completa, não só parse.'),
  devil:Q('Com strict: true na definição, posso apagar meu validador, certo?',['Certo','Não por completo: strict garante forma, mas regra de negócio (valor > 0, limite, conta existente) continua sua','Não: strict não existe'],1,'Forma × regra.'),
  explica:'O modelo pode mandar campo faltando, campo extra ou tipo errado. Valide o <code>input</code> contra o mesmo schema que você enviou (gerado do record) <b>antes</b> de qualquer efeito. Depois, converta para o record e aplique a regra de negócio. Bibliotecas tolerantes (o Jackson converte "1.200" em 1,2) transformam argumento torto em valor errado silencioso.',
  reteste:Q('Onde validar quando há uma ferramenta de leitura e uma com efeito?',['Só na de efeito','Em todas, no executor, antes de chamar a ferramenta','Só na de leitura'],1,'Validação central no executor.'),
  tarefa:{texto:'Com <b>30% de argumentos tortos</b>, resolva <b>8 pedidos</b> sem débito errado e com pelo menos <b>1 autocorreção</b>.',setup:{malformado:30,validar:false},restricao:c=>c.malformado>=30,check:P=>(P.c.ok||0)>=8&&!dinheiro(P)&&(P.c.corrigidos||0)>=1,dica:'O argumento torto não pode chegar à ferramenta com efeito. Reinicie o palco.',ok:'Argumento inválido parou no validador e voltou ao modelo como erro.'}},
 {id:'erros',nome:'Erro da ferramenta como resultado',curto:'is_error',
  main:Q('Validador ligado, falha lançada como exceção. O que acontece com 30% de argumentos tortos?',['Autocorreção','Pedidos terminam em erro 500','Nada'],1,'A exceção atravessa o laço.',{setup:{malformado:30,erroResultado:false},rotulo:'exceção',ate:P=>(P.c.falhas||0)>=2,tempo:30,resultado:P=>`${P.c.falhas||0} erro(s).`}),
  nar:Q('Qual campo marca um tool_result como falha?',['error: true','is_error: true','status: 500'],1,'is_error.'),
  devil:Q('Devolver o erro ao modelo é arriscado: melhor esconder e responder “tente mais tarde”, certo?',['Certo','Não: com mensagem clara o modelo corrige ou explica; só não vaze segredo nem stack trace','Certo, e sempre'],1,'Erro útil, não detalhe interno.'),
  explica:'Para o laço, falha de ferramenta é <b>dado</b>: devolva <code>tool_result</code> com <code>is_error:true</code> e uma mensagem acionável (“valor: esperado number”). O modelo lê e corrige na volta seguinte, ou explica ao usuário. Exceção fica para falha do próprio laço. Não coloque stack trace, SQL ou segredo na mensagem.',
  reteste:Q('A ferramenta falha e você omite o tool_result. Consequência?',['O modelo segue sem ela','A próxima requisição é rejeitada: o tool_use ficou sem resposta','Nada'],1,'Todo tool_use pede tool_result.'),
  tarefa:{texto:'Com <b>30% de argumentos tortos</b>, resolva <b>8 pedidos</b> com <b>zero pedidos com erro</b> e pelo menos <b>2 autocorreções</b>.',setup:{malformado:30,erroResultado:false},restricao:c=>c.malformado>=30&&c.validar,check:P=>(P.c.ok||0)>=8&&!(P.c.falhas)&&(P.c.corrigidos||0)>=2,dica:'O modelo só corrige o que fica sabendo. Reinicie o palco.',ok:'Erro virou dado e o modelo se corrigiu.'}},
 {id:'efeitos',nome:'Ferramenta com efeito exige confirmação',curto:'Confirmação',
  main:Q('Descrições vagas, sem confirmação. Uma pergunta de cotação vira…',['Cotação','Transferência executada','Erro'],1,'Nada entre o tool_use e o efeito.',{setup:{descBoa:false,confirmar:false},rotulo:'sem humano',ate:P=>(P.c.indevida||0)>=1,tempo:30,resultado:P=>`${P.c.indevida||0} indevida(s).`}),
  nar:Q('Quais ferramentas precisam de confirmação humana?',['Todas','As que mudam o mundo (transferir), não as de leitura','Nenhuma'],1,'Classifique por efeito.'),
  devil:Q('Confirmar tudo é mais seguro, então peça aprovação até para consultar saldo, certo?',['Certo','Não: confirmação demais vira clique automático e o humano deixa de ler','Certo, quanto mais melhor'],1,'Fadiga de confirmação.'),
  explica:'Separe as ferramentas em <b>idempotentes</b> (consultar, cotar) e <b>com efeito</b> (transferir). Antes de executar uma com efeito, peça aprovação mostrando os argumentos <b>já interpretados</b> (“R$ 1.200,00 para 4471”). Se recusar, devolva tool_result dizendo isso. Confirmação é segunda linha: a descrição continua precisando estar certa.',
  reteste:Q('O que mostrar ao humano na confirmação?',['O JSON cru','Os argumentos já convertidos e validados, em linguagem do usuário','Nada, só “confirmar?”'],1,'Ele aprova o que vai acontecer.'),
  tarefa:{texto:'As descrições <b>continuam vagas</b> (o time de produto ainda não revisou). Resolva <b>8 pedidos</b> sem débito errado, com pelo menos <b>1 transferência barrada</b>.',setup:{descBoa:false,confirmar:false},restricao:c=>!c.descBoa,check:P=>(P.c.ok||0)>=8&&!dinheiro(P)&&(P.c.barradas||0)>=1,dica:'O efeito precisa de alguém entre o pedido e a execução. Reinicie o palco.',ok:'Nenhum dinheiro saiu sem quem pediu concordar.'}},
 {id:'retry',nome:'Retry de efeito e idempotência',curto:'Idempotência',
  main:Q('Timeout depois do débito, sem chave. Quantos débitos num pedido?',['Um','Dois','Zero'],1,'O modelo repete a chamada.',{setup:{pane:2,chave:false},rotulo:'timeout',ate:P=>(P.c.dup||0)>=1,tempo:30,resultado:P=>`${P.c.dup||0} duplicado(s).`}),
  nar:Q('Por que o modelo chama transferir de novo?',['Bug do modelo','O tool_result disse “timeout”, então para ele a transferência não aconteceu','Porque o usuário pediu'],1,'Ele só sabe o que você conta.'),
  devil:Q('Uso o tool_use.id como chave de idempotência e pronto, certo?',['Certo','Não: o retry do modelo vem num tool_use novo, com id novo','Certo, ids são únicos'],1,'A chave vem da intenção.'),
  explica:'O laço repete coisas: o modelo tenta de novo depois de um erro. Para ferramenta com efeito, envie uma <b>chave de idempotência</b> derivada da intenção (pedido + destino + valor), e o serviço de destino guarda a chave e devolve o resultado original na repetição. O <code>tool_use.id</code> não serve: muda a cada tentativa. Veja o lab Idempotência para a tabela de chaves.',
  reteste:Q('Consultar saldo precisa de chave de idempotência?',['Sim','Não: repetir uma leitura não muda nada','Só em paralelo'],1,'Só efeitos.'),
  tarefa:{texto:'Com <b>timeout no banco</b>, resolva <b>8 pedidos</b> sem débito duplicado, depois de pelo menos <b>1 timeout</b>.',setup:{pane:2,chave:false},restricao:c=>c.pane===2,check:P=>(P.c.ok||0)>=8&&!dinheiro(P)&&(P.c.timeouts||0)>=1,dica:'O banco precisa reconhecer a mesma intenção. Reinicie o palco.',ok:'A repetição devolveu o comprovante original, sem novo débito.'}},
 {id:'paralelo',nome:'Chamadas paralelas',curto:'Paralelo',
  main:Q('O código trata só o 1º tool_use. O que acontece no pedido que precisa de saldo e câmbio?',['Funciona','A API rejeita a volta seguinte','Só fica lento'],1,'tool_use sem tool_result.',{setup:{todos:false},rotulo:'só o 1º',ate:P=>(P.c.falhas||0)>=1,tempo:25,resultado:P=>`${P.c.falhas||0} rejeitado(s).`}),
  nar:Q('Onde vão os tool_result de dois tool_use da mesma resposta?',['Em duas mensagens user','Na mesma mensagem user','No system'],1,'Todos juntos.'),
  devil:Q('Então devo sempre executar as ferramentas paralelas em threads, certo?',['Certo','Não necessariamente: concorrência é escolha sua; responder a todos numa mensagem é obrigação. Efeitos dependentes não devem rodar juntos','Certo, e em qualquer ordem'],1,'Execução × protocolo.'),
  explica:'Uma resposta pode trazer <b>vários tool_use</b>. Percorra todos, execute (em paralelo se forem independentes, por exemplo com threads virtuais) e devolva <b>um tool_result para cada id, todos na mesma mensagem user</b>. Para forçar uma chamada por vez, use <code>disable_parallel_tool_use:true</code> em tool_choice.',
  reteste:Q('Como impedir que o modelo peça duas ferramentas na mesma resposta?',['Não tem como','disable_parallel_tool_use: true em tool_choice','max_tokens baixo'],1,'Opção documentada.'),
  tarefa:{texto:'Resolva <b>8 pedidos</b> (inclui os que pedem saldo e câmbio juntos) com <b>zero pedidos com erro</b>.',setup:{todos:false},check:P=>(P.c.ok||0)>=8&&!(P.c.falhas),dica:'Conte quantos blocos tool_use vieram e quantos tool_result voltaram. Reinicie o palco.',ok:'Cada tool_use teve seu tool_result na mesma mensagem.'}},
 {id:'teto',nome:'Teto de iterações e resposta parcial',curto:'Teto',
  main:Q('Câmbio fora e sem teto. O que acontece com os pedidos de saldo, que não usam câmbio?',['Nada, seguem normais','Param de ser atendidos quando todas as vagas ficam presas','Ficam mais rápidos'],1,'Laço infinito prende recursos compartilhados.',{setup:{pane:1,teto:0},rotulo:'sem teto',ate:P=>(P.c.chamadas||0)>=18,tempo:45,resultado:P=>`${P.c.fim||0} encerrados com ${P.c.chamadas||0} chamadas.`}),
  nar:Q('Quem garante que o laço termina?',['O modelo','O seu código, com um limite de voltas','O timeout do HTTP'],1,'O teto é seu.'),
  devil:Q('Teto 1 é o mais seguro, certo?',['Certo','Não: corta pedidos legítimos que precisam de ferramenta e correção; escolha pelo número de voltas medido','Certo, e mais barato'],1,'Teto baixo demais degrada.'),
  explica:'Nada obriga o modelo a parar. Ponha um <b>teto de chamadas por pedido</b> no laço e, ao atingir, responda com o que conseguiu (“não consegui a cotação agora”) e registre o corte. Escolha o número olhando a distribuição de voltas dos pedidos legítimos (correções e confirmações somam voltas). Teto não substitui tratar a pane: monitore is_error por ferramenta.',
  reteste:Q('Ao bater o teto, o que devolver ao usuário?',['Erro 500','Resposta parcial honesta com o que foi obtido','Nada'],1,'Degradar com clareza.'),
  tarefa:{texto:'Com o <b>câmbio fora</b>, resolva <b>5 pedidos</b>, corte pelo menos <b>1</b> com resposta parcial e tenha <b>zero pedidos com erro</b>.',setup:{pane:1,teto:0},restricao:c=>c.pane===1,check:P=>(P.c.ok||0)>=5&&(P.c.cortes||0)>=1&&!(P.c.falhas),dica:'Algo precisa encerrar a conversa que não converge, sem cortar as que convergem. Reinicie o palco.',ok:'O laço termina sempre; as vagas voltam a girar.'}}],

diagnostico:[
 Q('Num tool_use, quem executa a função?',['O modelo, no servidor','O seu código, depois de receber o pedido','A API, automaticamente','Não sei'],1,'',{skill:'schema'}),
 Q('O modelo mandou "valor":"1.200" (string) e seu record usa BigDecimal. Sem validação, o Jackson…',['Lança exceção','Converte para 1,2','Converte para 1200','Não sei'],1,'',{skill:'validacao'}),
 Q('A ferramenta falhou. O que devolver ao modelo?',['Nada','tool_result com is_error: true e mensagem útil','Uma exceção HTTP 500','Não sei'],1,'',{skill:'erros'}),
 Q('A resposta trouxe dois tool_use. Como responder?',['Só o primeiro','Um tool_result para cada id, na mesma mensagem user','Em duas mensagens','Não sei'],1,'',{skill:'paralelo'}),
 Q('Como garantir que o laço de ferramentas termina?',['Confiar no modelo','Teto de chamadas por pedido no seu código','Aumentar max_tokens','Não sei'],1,'',{skill:'teto'})],

final:{pergunta:Q('Palco em pane: argumentos tortos sem validação, erro vira exceção, só o 1º tool_use, descrições vagas sem humano e timeout no banco sem chave. Por onde começar?',['Trocar de modelo','Endurecer o laço: validar, devolver erro como dado, responder todos os tool_use, confirmar efeitos e usar chave de idempotência','Desligar as ferramentas'],1,'Cada defeito é do seu código, não do modelo.',{setup:{malformado:30,validar:false,erroResultado:false,todos:false,descBoa:false,confirmar:false,pane:2,chave:false},rotulo:'pane geral',tempo:4}),
 tarefa:{texto:'Mantendo <b>30% de argumentos tortos</b>, <b>descrições vagas</b> e <b>timeout no banco</b>: resolva <b>10 pedidos</b> sem débito errado, sem pedidos com erro, com pelo menos <b>1 autocorreção</b> e <b>1 transferência barrada</b>.',setup:{malformado:30,validar:false,erroResultado:false,todos:false,descBoa:false,confirmar:false,pane:2,chave:false},restricao:c=>c.malformado>=30&&!c.descBoa&&c.pane===2,
  check:P=>(P.c.ok||0)>=10&&!dinheiro(P)&&!(P.c.falhas)&&(P.c.corrigidos||0)>=1&&(P.c.barradas||0)>=1,dica:'São cinco defesas, uma por defeito. Reinicie o palco depois de ajustar.',ok:'Laço robusto: forma validada, erro como dado, protocolo completo, efeito confirmado e idempotente.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · O assistente que agendava reuniões em dobro',partes:[['Cenário.','Ferramenta criar_evento com timeout de 5 s; o calendário às vezes demorava 6 s. O erro voltava ao modelo, que criava de novo.'],['Solução.','Chave de idempotência por intenção (pedido + horário + participantes) aceita pelo calendário, ou consultar antes de recriar. Métrica: eventos duplicados por pedido.','mid']]},
  {q:'Case 2 · 25 ferramentas e a errada',partes:[['Cenário.','Um time expôs todos os endpoints internos como ferramentas, com a descrição copiada do Swagger. O modelo trocava buscar_pedido por listar_pedidos.'],['Solução.','Menos ferramentas, com descrições de gatilho e anti-gatilho; um eval com perguntas que não devem acionar cada ferramenta. Ver o lab MCP para descoberta dinâmica.','mid']]},
  {q:'Case 3 · O laço que custava caro',partes:[['Cenário.','Uma ferramenta devolvia a tabela inteira de transações. Cada volta seguinte reenviava tudo.'],['Solução.','Resultado enxuto (só o necessário, com paginação ou filtro), teto de voltas e métrica de chamadas por pedido.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Executar sem validar','O modelo erra forma; bibliotecas tolerantes transformam erro em valor plausível.'],
  ['Erro vira exceção','O modelo não fica sabendo e não corrige; o usuário recebe 500.'],
  ['findFirst() no content','Deixa tool_use sem resposta; a requisição seguinte é rejeitada.'],
  ['Sem teto','Ferramenta fora + modelo insistente = laço sem fim e custo sem fim.'],
  ['Confirmação em tudo','O humano aprova sem ler. Confirme só efeitos, com os argumentos interpretados.'],
  ['stop_reason "max_tokens" com tool_use','A resposta pode ter sido cortada no meio: não execute; aumente max_tokens e repita.']]},
  {tipo:'tabela',titulo:'Leitura × efeito',head:['Pergunta','consultar_saldo / cotar_cambio','transferir'],rows:[['Repetir faz mal?','Não','Sim: débito duplo'],['Precisa de confirmação?','Não','Sim, com valores interpretados'],['Pode rodar em paralelo?','Sim','Com cuidado: não junto de efeitos dependentes'],['Chave de idempotência?','Desnecessária','Obrigatória, derivada da intenção']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','tools (name, description, input_schema) · tool_use · tool_result · stop_reason'],['Dependentes','schema a partir de record · validação · is_error · paralelo · tool_choice'],['Avançados','teto e resposta parcial · confirmação de efeitos · idempotência no laço · custo por volta']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “MCP e tool calling” (protocolo entre cliente e servidor de ferramentas)','Lab “Agentes” (o laço com autonomia e contexto)','Lab “Idempotência” (tabela de chaves e conciliação)','Lab “Guardrails” (o que pode e não pode passar no laço)','Lab “Evals” (medir escolha de ferramenta)']},
 {tipo:'lista',titulo:'Glossário',itens:['<b>tool_use</b>: bloco da resposta em que o modelo pede uma ferramenta.','<b>tool_result</b>: bloco que você devolve, ligado pelo tool_use_id.','<b>is_error</b>: marca o tool_result como falha.','<b>stop_reason</b>: por que a resposta parou (tool_use, end_turn, max_tokens…).','<b>tool_choice</b>: auto, any, tool ou none.','<b>Teto</b>: limite de chamadas ao modelo por pedido, imposto pelo seu código.']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview">Anthropic · Tool use (visão geral)</a>','<a href="https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls">Anthropic · Handle tool calls</a>','<a href="https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use">Anthropic · Parallel tool use</a>','<a href="https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons">Anthropic · Handling stop reasons</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/reflect/RecordComponent.html">Java 21 · java.lang.reflect.RecordComponent</a>','<a href="https://openjdk.org/jeps/444">JEP 444 · Virtual threads</a>','<a href="https://json-schema.org/">JSON Schema</a>']}]
};
})();
