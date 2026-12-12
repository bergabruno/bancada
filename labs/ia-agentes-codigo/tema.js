/* Tema: Agentes de código e revisão automática: o laço ler → editar → verificar → iterar, PRs pequenos,
   revisor automático com severidade e evidência, humano no merge e CI como juiz (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- simulação do palco ----------
 Repositório fictício “loja-api” (Java, 3 módulos: pedidos, checkout, relatorios). Tickets chegam em ordem fixa,
 um ciclo de 6 tipos, e um agente de código resolve um por vez:
  A rotina: ajuste num arquivo só.
  C cópias: mudar a regra de arredondamento do frete; checkout e relatorios têm cópias da conta (busca acha).
  D difícil: a 1ª correção está errada; o teste do próprio módulo pega e a 2ª acerta.
  B convenção: valor monetário; a regra do repo (no arquivo de instruções) é centavos em long, nunca double.
  E borda: endpoint paginado sem teto de tamanho; nenhum teste cobre; um revisor que lê o diff pega.
  F ambíguo: “permitir cancelar pedido”; o agente libera para qualquer status e escreve testes que concordam
    com ele. Só quem conhece a intenção (o humano que revisa) pega.
 O “modelo” é um roteiro determinístico. Linhas por ticket e comentários do revisor são ILUSTRATIVOS. */
const TIPOS={
 A:{nome:'rotina',sub:'ajuste simples'},
 C:{nome:'cópias',sub:'regra em 3 módulos'},
 D:{nome:'difícil',sub:'1ª correção erra'},
 B:{nome:'convenção',sub:'dinheiro'},
 E:{nome:'borda',sub:'sem teste'},
 F:{nome:'ambíguo',sub:'2 leituras'}};
const CICLO=['A','C','D','B','E','F'];
const LINHAS=60, LIM_HUMANO=150, LIM_COMENT=5, RUIDO_TK=3;
const VERIF=['nenhuma','só compila','testes'];
const REV=['desligado','comenta tudo','alta + evidência'];
const MERGE=['auto-merge com CI verde','humano aprova + CI obrigatório','humano aprova, CI opcional'];
const defeitos=t=>t.d||t.cop>0||t.conv||t.borda||t.req;
const media=(P,k)=>(P.c[k]||0)/Math.max(1,P.c.prs||0);
const fm=v=>(Math.round(v*10)/10).toString().replace('.',',');

function novo(P){const s=P.s,c=P.cfg;s.ocupado=true;const n=++s.n,k=CICLO[(n-1)%6];
 const t={id:n,k,d:k==='D',cop:0,conv:false,borda:k==='E',req:k==='F',voltou:false,tent:0};
 s.atual='#'+n+' '+TIPOS[k].nome;P.log('ticket',{id:n,k});
 P.send('ticket','contexto','ok',()=>{
  if(k==='C'&&!c.busca)t.cop=2;
  if(k==='B'&&!c.instrucoes){t.conv=true;P.count('conv')}
  P.send('contexto','agente',c.instrucoes&&c.busca?'ok':'mid',()=>tentar(P,t,1))})}

function tentar(P,t,i){const c=P.cfg;t.tent=i;P.count('edicoes');
 if(c.verificar<2){
  P.send('agente','testes',c.verificar?'mid':'blocked',()=>P.send('testes','pr','mid',()=>noLote(P,t)));return}
 P.count('testRuns');
 /* sem arquivo de instruções o agente não sabe o comando da suíte: roda só os testes do módulo que editou */
 const pega=t.d||(c.instrucoes&&t.cop>0);
 P.send('agente','testes','ok',()=>{
  if(!pega)return P.send('testes','pr','ok',()=>noLote(P,t));
  P.count('vermelhoLocal');
  P.send('testes','agente','fail',()=>{
   if(t.d)t.d=false;else t.cop--;   /* o build para no 1º módulo que falha: uma cópia por rodada */
   if(i>=c.iteracoes)return parar(P,t);
   tentar(P,t,i+1)},{ring:true})})}

function parar(P,t){const s=P.s;
 P.send('agente','humano','mid',()=>{P.count('parados');P.win('tk','mid');P.flash('humano','mid');
  s.ultimo='parado';s.ocupado=false;P.log('parado',{id:t.id,k:t.k})})}

function noLote(P,t){const s=P.s;s.lote.push(t);
 if(s.lote.length>=P.cfg.lote)return abrirPR(P);
 s.ocupado=false}

function voltar(P,de,pr,lista,depois){
 P.count('retrab');lista.forEach(t=>t.voltou=true);pr.voltas++;
 P.send(de,'agente','mid',()=>P.send('agente',de,'ok',depois),{ring:true})}

function abrirPR(P){const s=P.s,c=P.cfg;const tks=s.lote;s.lote=[];
 const pr={tks,linhas:tks.length*LINHAS,voltas:0};P.count('prs');P.count('linhasTot',pr.linhas);
 const etapaRevisor=()=>{
  if(c.revisor===0)return P.send('revisor','humano','ok',etapaHumano);
  const reais=tks.filter(t=>t.borda||t.conv);
  const ruido=c.revisor===1?RUIDO_TK*tks.length:0;const total=ruido+reais.length;
  P.count('coment',total);P.count('ruido',ruido);
  if(c.revisor===1&&total>LIM_COMENT){if(reais.length)P.count('enterrados',reais.length);
   P.flash('revisor','alert');return P.send('revisor','humano','mid',etapaHumano)}
  if(!reais.length)return P.send('revisor','humano','ok',etapaHumano);
  P.count('achadosRev',reais.length);
  voltar(P,'revisor',pr,reais,()=>{reais.forEach(t=>{t.borda=false;t.conv=false});P.send('revisor','humano','ok',etapaHumano)})};
 const etapaHumano=()=>{
  if(c.merge===0)return P.send('humano','ci','ok',etapaCI);
  if(pr.linhas>LIM_HUMANO){P.count('olho');return P.send('humano','ci','mid',etapaCI)}
  const pegos=tks.filter(t=>t.req||t.conv);
  if(!pegos.length)return P.send('humano','ci','ok',etapaCI);
  P.count('achadosHum',pegos.length);
  voltar(P,'humano',pr,pegos,()=>{pegos.forEach(t=>{t.req=false;t.conv=false});P.send('humano','ci','ok',etapaCI)})};
 const etapaCI=()=>{
  if(c.merge===2)return P.send('ci','main','mid',merge);
  const quebra=tks.filter(t=>t.d||t.cop>0);
  if(!quebra.length)return P.send('ci','main','ok',merge);
  P.count('ciRed');P.flash('ci','alert');
  voltar(P,'ci',pr,quebra,()=>{quebra.forEach(t=>{t.d=false;t.cop=0});P.send('ci','main','ok',merge)})};
 const merge=()=>{let esc=0;
  tks.forEach(t=>{if(defeitos(t)){esc++;P.count('escapes');
    if(t.d)P.count('escD');if(t.cop>0)P.count('escC');if(t.conv)P.count('escConv');if(t.borda)P.count('escE');if(t.req)P.count('escF');
    P.win('tk','fail')}else{P.count('ok');P.win('tk',t.voltou?'mid':'ok')}});
  P.log('merge',{tickets:tks.map(t=>t.k).join(''),linhas:pr.linhas,voltas:pr.voltas,esc});
  s.ultimo=esc?'escape':pr.voltas?'voltou':'limpo';
  P.send('main','prod',esc?'fail':'ok',()=>{P.flash('prod',esc?'alert':'on');s.ocupado=false})};
 P.send('pr','revisor',c.revisor?'ok':'blocked',etapaRevisor)}

const palco={
 nodes:[
  {id:'ticket',label:'Ticket',x:.1,y:.16},{id:'contexto',label:'Contexto',x:.36,y:.16},{id:'agente',label:'Agente',x:.62,y:.16},{id:'testes',label:'Testes',x:.88,y:.16},
  {id:'ci',label:'CI',x:.1,y:.5},{id:'humano',label:'Humano',x:.36,y:.5},{id:'revisor',label:'Revisor',x:.62,y:.5},{id:'pr',label:'PR',x:.88,y:.5},
  {id:'main',label:'main',x:.1,y:.84},{id:'prod',label:'Produção',x:.36,y:.84}],
 edges:[{from:'ticket',to:'contexto'},{from:'contexto',to:'agente'},{from:'agente',to:'testes'},{from:'testes',to:'pr'},
  {from:'pr',to:'revisor'},{from:'revisor',to:'humano'},{from:'humano',to:'ci'},{from:'ci',to:'main'},{from:'main',to:'prod'},
  {from:'revisor',to:'agente',dash:true},{from:'humano',to:'agente',dash:true},{from:'ci',to:'agente',dash:true}],
 defaults:{instrucoes:true,busca:true,verificar:2,iteracoes:3,lote:1,revisor:2,merge:1},
 controls:[
  {type:'toggle',key:'instrucoes',label:'Arquivo de instruções do repo (comandos e convenções)'},
  {type:'toggle',key:'busca',label:'Buscar no código antes de editar'},
  {type:'range',key:'verificar',label:'Verificação local antes do PR',min:0,max:2,fmt:v=>VERIF[v]},
  {type:'range',key:'iteracoes',label:'Tentativas do agente por ticket',min:1,max:5},
  {type:'range',key:'lote',label:'Tickets por PR (~60 linhas cada, ilustr.)',min:1,max:4},
  {type:'range',key:'revisor',label:'Revisor automático',min:0,max:2,fmt:v=>REV[v]},
  {type:'range',key:'merge',label:'Quem decide o merge',min:0,max:2,fmt:v=>MERGE[v]}],
 presets:[
  {label:'Fluxo saudável',cfg:{}},
  {label:'Agente às cegas',cfg:{instrucoes:false,busca:false}},
  {label:'Pronto sem rodar teste',cfg:{verificar:0,merge:2}},
  {label:'PR gigante',cfg:{lote:4}},
  {label:'Revisor barulhento',cfg:{revisor:1,lote:2}},
  {label:'Auto-merge',cfg:{merge:0}},
  {label:'Orçamento de 1 tentativa',cfg:{iteracoes:1}}],
 counters:[
  {key:'ok',label:'Entregues sem defeito'},
  {key:'escapes',label:'Defeitos na main',tone:'fail'},
  {key:'parados',label:'Parados c/ relatório',tone:'mid'},
  {key:'retrab',label:'Voltas do PR',tone:'mid'},
  {key:'cpr',label:'Comentários/PR',get:P=>fm(media(P,'coment')),dep:['coment','prs']},
  {key:'lpr',label:'Linhas/PR (ilustr.)',get:P=>String(Math.round(media(P,'linhasTot'))),dep:['linhasTot','prs']}],
 windows:[{key:'tk',label:'Últimos tickets',size:12}],
 legend:[['ok','passo certo, teste verde, merge limpo'],['mid','contexto incompleto, volta do PR ou parada com relatório'],['fail','teste vermelho, CI vermelho ou defeito na main'],['mute','etapa que não rodou']],
 configNome:'agente-codigo.yml (simulação)',
 init(P){return {n:0,ocupado:false,lote:[],atual:'',ultimo:''}},
 tick(P){P.every('novo',.8,()=>{if(!P.s.ocupado)novo(P)})},
 paint(P){const c=P.cfg,s=P.s;
  P.node('ticket',{st:s.n?'on':'idle',sub:s.atual||'fila'});
  P.node('contexto',{st:c.instrucoes&&c.busca?'on':c.instrucoes||c.busca?'mid':'alert',sub:c.instrucoes&&c.busca?'instr. + busca':c.instrucoes?'só instruções':c.busca?'só busca':'só o ticket'});
  P.node('agente',{st:'on',sub:c.iteracoes+' tentativa'+(c.iteracoes>1?'s':'')});
  P.node('testes',{st:c.verificar===2?(c.instrucoes?'on':'mid'):c.verificar?'mid':'off',sub:c.verificar===2?(c.instrucoes?'suíte toda':'só o módulo'):VERIF[c.verificar]});
  P.node('pr',{st:c.lote>2?'alert':'on',sub:(c.lote*LINHAS)+' linhas'});
  P.node('revisor',{st:!c.revisor?'off':c.revisor===1?(c.lote*RUIDO_TK>LIM_COMENT?'alert':'mid'):'on',sub:['desligado','comenta tudo','filtrado'][c.revisor]});
  P.node('humano',{st:c.merge===0?'off':c.lote*LINHAS>LIM_HUMANO?'alert':'on',sub:c.merge===0?'fora do merge':c.lote*LINHAS>LIM_HUMANO?'aprova no olho':'lê o diff'});
  P.node('ci',{st:c.merge===2?'off':(P.c.ciRed?'mid':'on'),sub:c.merge===2?'opcional':'obrigatório'});
  P.node('main',{st:P.c.escapes?'alert':P.c.ok?'on':'idle',sub:(P.c.ok||0)+' ok · '+(P.c.escapes||0)+' def.'});
  P.node('prod',{st:P.c.escapes?'alert':'on',sub:P.c.escapes?'bug em uso':'estável'})},
 configText(c){return [
  'agente:',
  '  contexto:',
  '    arquivo_instrucoes: '+(c.instrucoes?'AGENTS.md   # comando da suíte, convenções, limites':'ausente   # o agente adivinha o comando e a convenção'),
  '    buscar_antes_de_editar: '+(c.busca?'true   # git grep pelo símbolo e por cópias da regra':'false'),
  '  verificacao: '+['nenhuma   # declara pronto sem rodar nada','./gradlew compileJava   # só compila','./gradlew check   # testes'+(c.instrucoes?' da suíte toda':' (sem instruções: só o módulo editado)')][c.verificar],
  '  max_tentativas: '+c.iteracoes+'   # ao esgotar: para e devolve relatório ao humano',
  'pr:',
  '  tickets_por_pr: '+c.lote+'   # ~'+(c.lote*LINHAS)+' linhas (ilustrativo)',
  'revisao_automatica: '+['desligada','{ filtro: nenhum }   # estilo, palpites e achados reais misturados','{ severidade_minima: alta, exige_evidencia: true, max_comentarios: '+LIM_COMENT+' }'][c.revisor],
  'merge:',
  '  aprovacao_humana: '+(c.merge===0?'false   # auto-merge':'obrigatoria'),
  '  ci_obrigatorio: '+(c.merge===2?'false':'true   # ./gradlew check no servidor, ambiente limpo'),
  '# simulação: ciclo fixo de 6 tickets (A C D B E F); números ilustrativos'].join('\n')},
 leitura(P){const c=P.cfg,t=[];const C=P.c;
  t.push(`<b>${C.ok||0}</b> ticket(s) entregues sem defeito, <b>${C.escapes||0}</b> defeito(s) na main, <b>${C.parados||0}</b> parado(s) com relatório e <b>${C.retrab||0}</b> volta(s) de PR, em ${C.prs||0} PR(s).`);
  if(C.escD)t.push(`<b>${C.escD}</b> correção(ões) erradas chegaram à main: nenhum teste rodou antes do merge.`);
  if(C.escC)t.push(`<b>${C.escC}</b> mudança(s) de regra ficaram pela metade: cópias da conta em outros módulos não foram tocadas.`);
  if(C.escConv)t.push(`<b>${C.escConv}</b> valor(es) monetário(s) em double na main, contra a convenção do repo.`);
  if(C.escE)t.push(`<b>${C.escE}</b> endpoint(s) paginado(s) sem teto: nenhum teste cobre, e o revisor não pegou ou não foi lido.`);
  if(C.escF)t.push(`<b>${C.escF}</b> ticket(s) ambíguo(s) entregues na leitura errada, com testes verdes que concordam com o agente.`);
  if(C.enterrados)t.push(`<b>${C.enterrados}</b> achado(s) reais do revisor ficaram enterrados em ${fm(media(P,'coment'))} comentários por PR.`);
  if(C.olho)t.push(`<b>${C.olho}</b> PR(s) acima de ${LIM_HUMANO} linhas foram aprovados no olho.`);
  if(C.ciRed)t.push(`O CI ficou vermelho <b>${C.ciRed}</b> vez(es) e devolveu o PR.`);
  if(C.vermelhoLocal)t.push(`O laço local viu <b>${C.vermelhoLocal}</b> teste(s) vermelho(s) e iterou antes de abrir PR.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Laço do agente de código','Ler o repositório, editar, rodar um comando que verifica (testes, build, lint) e ler o resultado; repetir até verde ou até o orçamento acabar.','O que transforma “o modelo escreveu código” em “o código passa no que o repo considera pronto” é a verificação executável dentro do laço. Sem ela, “pronto” é opinião.','Cozinheiro que prova o molho antes de servir.','editar Frete.java → ./gradlew check → FreteTest falhou → ler o log → editar de novo → verde.'],
 ['Arquivo de instruções do repo','Um arquivo versionado na raiz (o formato AGENTS.md é um exemplo comum) com comandos de build e teste, convenções e limites do projeto.','Curto e verificável: “a suíte é ./gradlew check”, “dinheiro é long em centavos”. Regra que dá para checar por ferramenta (lint, teste de arquitetura) é melhor como ferramenta; o arquivo aponta para ela.','Manual de boas-vindas de quem chega no time.','“Valores monetários: long em centavos. Nunca double.”'],
 ['Busca no código','Antes de editar, procurar quem usa o símbolo, onde a regra se repete e como o repo já resolve problemas parecidos (git grep, busca semântica, navegação por referências).','Barata e determinística. Evita a mudança pela metade e a reinvenção de um utilitário que já existe. Não garante achar cópia escrita de outro jeito: o teste continua sendo a rede.','Olhar o mapa antes de sair dirigindo.','git grep -n "setScale(0, RoundingMode" → 3 lugares, não 1.'],
 ['Testes como verificação','O sinal que fecha o laço. O agente roda o comando da suíte e lê o fim do log; a falha vira contexto da próxima tentativa.','Só pega o que algum teste cobre. Testes que o próprio agente escreveu podem concordar com um entendimento errado do pedido: verde não é sinônimo de certo.','Gabarito: confere a conta, não a pergunta.','FreteTest > arredonda FAILED: expected 1250 but was 1249.'],
 ['Orçamento de tentativas e parada honesta','Um limite de iterações (ou de tempo/tokens) por ticket. Ao esgotar, o agente para e devolve um relatório: o que tentou, o último erro, onde suspeita estar o problema.','Parar com relatório é resultado legítimo, não falha. Baixo demais corta tickets bons; sem limite, um ticket impossível consome tudo.','Cheque com valor máximo e recibo.','PARADO após 3 tentativas; último erro: …'],
 ['Tamanho da mudança','Linhas e arquivos tocados por PR. Mudanças pequenas e de um assunto só são mais fáceis de revisar, testar, reverter e bissectar.','Agentes produzem diff rápido; quem paga o tamanho é o revisor humano. Acima de algumas centenas de linhas (ilustrativo), a atenção cai e a aprovação vira “parece ok”.','Ler um contrato de 3 páginas × de 80 páginas.','1 ticket = 1 PR de ~60 linhas.'],
 ['Revisão automática de PR','Um modelo (ou ferramenta estática) lê o diff e comenta. Pega bem coisas locais e de padrão: borda sem tratamento, recurso não fechado, convenção violada, limite ausente.','Erra de dois jeitos: falso positivo (aponta o que não é problema) e ruído (estilo, palpite). Severidade, evidência e teto de comentários decidem se o achado real é lido.','Corretor ortográfico: útil até sublinhar o texto inteiro.','[ALTA] Pagina.java:18 tamanho sem teto · evidência: ?tamanho=100000 devolve 100000 linhas.'],
 ['Verificação de achado','Antes de agir sobre um comentário do revisor (humano ou agente), reproduzir: escrever o teste que falha, rodar a entrada, conferir a linha.','Achado sem evidência é hipótese. Aplicar sugestão sem verificar troca um problema imaginário por um real.','Laudo com exame anexado.','Teste novo: paginaComTamanhoGigante_limitaEm100 → vermelho → corrige → verde.'],
 ['Humano no merge','A aprovação final é de uma pessoa que conhece a intenção do pedido e responde pela mudança.','É quem pega “fez certo a coisa errada”: o requisito ambíguo que o agente leu de outro jeito. Só funciona se o PR couber na atenção dela.','O dono da obra confere se a janela ficou onde ele queria.','“Cancelar só vale para pedido ainda não separado.”'],
 ['CI como juiz','O pipeline roda a suíte e o build num ambiente limpo e é condição obrigatória de merge.','Não confia no “rodei aqui” de ninguém, humano ou agente. Pega o que o laço local não rodou. Não pega o que não tem teste.','Balança aferida: não importa quem pesou antes.','ci_obrigatorio: true; merge bloqueado com CI vermelho.']];

window.TEMA={
id:'ia-agentes-codigo',titulo:'Agentes de código e revisão automática',curto:'Agentes de código',alvo:4,
premissa:'Nível assumido: dev que já usa agentes de código no dia a dia. Pré-requisitos: labs “Agentes e multiagente” (agentes), “Planejamento e ReAct” (ia-planejamento-react) e “Testes” (testes). Este lab não repete o laço genérico de agente, a política de replanejamento nem multiagente: foca no agente que mexe em código, no PR que ele produz e em quem decide o merge. Permissões e sandbox ficam no lab “Segurança de agentes” (ia-seguranca-agentes); avaliação de agentes, em ia-avaliacao-agentes. O repositório “loja-api”, os tickets e o “modelo” do palco são fictícios e determinísticos; linhas, comentários e limites são ilustrativos. Nenhum recurso de produto específico é afirmado: o lab descreve o padrão. Estado em dez/2026.',
palco,
inicio:{titulo:'O agente escreve rápido. Quem prova que está certo é o teste, o revisor e quem aprova.',
 lead:'Um agente de código trabalha num laço: <b>lê o repositório</b>, <b>edita</b>, <b>roda testes e build</b> e <b>itera</b> com o que o log disse. O que entra no laço (arquivo de instruções, busca no código, o comando certo da suíte) decide quantas voltas ele dá e o que escapa. Depois vem o PR: o <b>tamanho</b> da mudança, um <b>revisor automático</b> que pode ajudar ou afogar, a <b>pessoa</b> que aprova e o <b>CI</b> que não aceita “rodei aqui”. Aqui você vê cada defeito escapar pela camada que faltou.',
 pontos:[['Por que existe','Gerar diff ficou barato. Verificar não ficou. O gargalo de um time com agentes deixa de ser escrever código e passa a ser saber se o código está certo, sem afogar quem revisa.'],
  ['O que muda em relação aos vizinhos','“Agentes” mostra o laço, contexto e harness no nível do time; “Planejamento e ReAct”, a política de decisão dentro de uma tarefa. Aqui o recorte é o agente que mexe em código: verificação executável, tamanho do PR, revisão automática e o caminho até a main.'],
  ['A propriedade a preservar','Nenhum defeito chega à main e nenhum ticket some: ou entra verde e revisado, ou para com um relatório honesto para uma pessoa.'],
  ['A decisão central','Cada camada pega uma classe de defeito: teste pega o que tem teste; revisor pega padrão local sem teste; humano pega intenção; CI pega o que ninguém rodou. Nenhuma substitui as outras, e todas dependem de PR pequeno.'],
  ['Premissa','O palco é um ciclo fixo de 6 tickets e um modelo roteirizado. Agentes reais erram de forma variável; as camadas são as mesmas, as taxas não. Linhas e comentários são ilustrativos.']]},
labIntro:'Mexa nos controles e acompanhe os tickets. O ciclo é fixo: A rotina, C regra copiada em 3 módulos, D correção difícil, B convenção de dinheiro, E borda sem teste, F pedido ambíguo. Abaixo, o que aconteceu com o último PR.',
labExtra(box,api){const {P,H,el}=api;const pre=el('pre',{style:'white-space:pre-wrap;word-break:break-word'});
 box.append(H('h3',null,'Últimos eventos'),H('p','muted','Simulação: ticket, parada e merge (tipos dos tickets do PR, linhas, voltas e defeitos que passaram).'),pre);
 let last='';const tm=setInterval(()=>{if(!pre.isConnected){clearInterval(tm);return}
  const L=(P.logs||[]).filter(l=>l&&(l.type==='merge'||l.type==='parado')).slice(-6);
  const t=L.length?L.map(l=>l.type==='parado'?'t='+l.t+'s · ticket #'+l.id+' ('+TIPOS[l.k].nome+') PARADO: orçamento esgotado, relatório ao humano':'t='+l.t+'s · PR ['+l.tickets+'] '+l.linhas+' linhas · '+l.voltas+' volta(s) · '+(l.esc?l.esc+' defeito(s) na main':'merge limpo')).join('\n'):'(nenhum PR fechado ainda)';if(t!==last){last=t;pre.textContent=t}},700)},

context:[
 {titulo:'Pronto, disse o agente',cfg:{verificar:0,merge:2},texto:'O agente edita e declara pronto sem rodar nada. O humano aprova um PR pequeno e legível; o CI não é obrigatório. A correção errada do ticket D vai para a main com cara de certa.',olhe:'o nó Testes apagado e Defeitos na main subindo a cada ciclo.',foco:['testes','main']},
 {titulo:'Rodar o teste fecha o laço',cfg:{},texto:'Com a suíte no laço, a 1ª tentativa do ticket D fica vermelha, o fim do log volta como contexto e a 2ª acerta. O PR já nasce verde: o CI confirma em vez de descobrir.',olhe:'token vermelho com anel voltando de Testes para Agente.',foco:['agente','testes']},
 {titulo:'Às cegas: sem instruções e sem busca',cfg:{instrucoes:false,busca:false},texto:'Sem o arquivo de instruções, o agente não sabe o comando da suíte (roda só o módulo que editou) nem a convenção de dinheiro. Sem busca, muda a regra de frete em um lugar e deixa duas cópias. O CI e o revisor devolvem o PR.',olhe:'Voltas do PR subindo; Contexto em alerta.',foco:['contexto','ci','revisor']},
 {titulo:'O PR de 240 linhas',cfg:{lote:4},texto:'Quatro tickets num PR só. O revisor automático continua pegando a borda, mas o humano não lê 240 linhas com a mesma atenção: o pedido ambíguo, que só ele pegaria, passa.',olhe:'Humano “aprova no olho” e defeito na main a cada PR com o ticket F.',foco:['pr','humano']},
 {titulo:'O revisor que comenta tudo',cfg:{revisor:1,lote:2},texto:'Revisor sem filtro: estilo, palpites e o achado real no mesmo saco. Com 6 ou mais comentários por PR, ninguém lê o sétimo. O endpoint sem teto de paginação vai para a main com um comentário certo, ignorado.',olhe:'Comentários/PR alto e o Revisor em alerta.',foco:['revisor','humano']},
 {titulo:'Auto-merge: CI verde não lê intenção',cfg:{merge:0},texto:'Sem humano no merge, tudo que tem teste passa limpo. O ticket ambíguo também: o agente escreveu testes que concordam com a leitura dele, e o CI aprova a coisa errada, bem feita.',olhe:'CI verde e mesmo assim defeito na main a cada ciclo.',foco:['humano','ci','main']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um <b>agente de código</b> é um laço de modelo + ferramentas que lê arquivos, busca no repositório, edita e executa comandos (build, testes, lint) até chegar a um estado que o repo considera pronto, e então propõe a mudança como PR. Em volta dele ficam as camadas que decidem o que entra na main: <b>revisão automática</b>, <b>revisão humana</b> e <b>CI obrigatório</b>.</p>'],
  ['Pré-requisitos e vizinhos','<p>Faça antes <b>Agentes e multiagente</b> (laço, contexto, harness, revisor como gargalo), <b>Planejamento e ReAct</b> (parada, guarda, orçamento) e <b>Testes</b> (pirâmide, dublês, flakiness). Depois: <b>Segurança de agentes</b> (permissões, sandbox, o que o agente pode executar), <b>Avaliação de agentes</b> (medir o agente com estado final e pass^k), <b>SDD</b> (critérios de aceite que viram testes) e <b>Hooks de agentes</b> (código determinístico nos pontos de decisão).</p>'],
  ['O que este lab não ensina','<p>Como configurar uma ferramenta específica, prompts de revisão, multiagente, permissões e sandbox em detalhe, nem escolha de modelo. Nenhum nome de produto, preço ou benchmark é afirmado como fato.</p>'],
  ['Permissões e sandbox (só a menção)','<p>Um agente que roda comandos precisa de limites: diretório de trabalho, rede, segredos, o que pede confirmação. O lab <b>Segurança de agentes</b> trata disso. Aqui assumimos um ambiente isolado em que rodar <code>./gradlew check</code> é seguro.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto e conceitos.</li><li>Passos 1 e 2: o laço e o contexto que importa.</li><li>Passos 3 e 4: PR pequeno e revisor com severidade e evidência.</li><li>Cenários e Lab livre.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Quem pega o quê (no palco e, em geral, na vida)',head:['Defeito','Teste local','Revisor automático','Humano','CI'],rows:[
  ['D · correção errada que um teste cobre','Pega, se rodar','Às vezes','Às vezes','Pega'],
  ['C · regra copiada em outros módulos','Pega só com a suíte toda','Raramente (não vê o resto do repo no diff)','Raramente','Pega'],
  ['B · convenção do repo violada','Não, se nenhum teste/lint checa','Pega, se conhece a convenção','Pega em PR pequeno','Não, sem regra automatizada'],
  ['E · borda sem teste (paginação sem teto)','Não','Pega bem: padrão local','Às vezes','Não'],
  ['F · pedido lido do jeito errado','Não: os testes concordam com o agente','Não: não conhece a intenção','Pega, se o PR cabe na atenção','Não']],
  nota:'Simplificação didática: no palco cada célula é determinística; na prática são probabilidades. A conclusão se mantém: as camadas são complementares.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['“Os testes passaram, então está certo”','Passaram os testes que existem. Se o agente escreveu os testes a partir da própria leitura do pedido, eles confirmam a leitura, não o pedido.'],
  ['“O revisor automático substitui o humano”','Ele pega padrão local (borda, recurso, convenção). Não sabe o que o pedido quis dizer e não responde pela mudança.'],
  ['Mais comentários = revisão melhor','Comentário é custo de atenção. Acima de um punhado por PR, o achado real compete com estilo e palpite e perde.'],
  ['“Já rodei os testes aqui”','O laço local é para chegar verde mais rápido. O juiz é o CI num ambiente limpo, obrigatório para merge.'],
  ['Parar sem concluir é falha do agente','Parar com relatório depois do orçamento é o comportamento correto. Falha é encerrar dizendo “pronto” sem evidência.'],
  ['Instruções longas = agente melhor','Arquivo curto com comandos e regras verificáveis. Regra que dá para checar com ferramenta vira ferramenta (lint, teste de arquitetura).']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Agente com verificação local (laço ler → editar → testar → iterar)','O repo tem suíte confiável e um comando conhecido; o ticket é delimitado.','Não há testes que cubram a área, ou a suíte é lenta/instável a ponto de o laço não fechar.','PR chega verde e com menos voltas; custa tempo de execução e tentativas por ticket.'],
   ['Humano escreve, agente só sugere trechos','Mudança de alto risco, área sem testes, requisito ainda nebuloso.','Tarefas repetitivas e bem cobertas por testes, em que o humano vira digitador.','Controle total e intenção clara; menor vazão.'],
   ['Revisor automático filtrado (severidade alta + evidência + teto)','PRs frequentes; há classes de defeito locais que testes não cobrem (borda, limites, convenção).','O time não tem tempo de calibrar o filtro e trata qualquer comentário como verdade.','Pega padrão local barato; perde achados de baixa severidade e não lê intenção.'],
   ['Revisor automático sem filtro','Experimentação curta, PRs minúsculos, para descobrir o que o revisor sabe pegar.','PR médio ou grande, ou como etapa permanente.','Mais achados brutos; ruído e falsos positivos enterram os reais e cansam quem lê.'],
   ['Auto-merge com CI verde','Mudanças mecânicas com verificação completa: atualização de dependência com suíte forte, formatação, regeneração de código.','Qualquer ticket com intenção de negócio ou requisito interpretável.','Vazão máxima; o que não tem teste passa sem ninguém ler.'],
   ['Humano aprova + CI obrigatório','Padrão para mudança de comportamento.','Nunca é “evitável”, mas fica caro se os PRs forem grandes: a aprovação vira carimbo.','Intenção conferida e juiz neutro; custa atenção humana, que só escala com PR pequeno.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Verde que confirma o erro','<p>O agente lê o pedido de um jeito, escreve código e testes coerentes com essa leitura, e tudo fica verde. Impacto: comportamento errado com aparência de qualidade. Detecção: critérios de aceite escritos antes (lab SDD), revisão humana focada em “é isso que foi pedido?”, reclamação de usuário. Recuperação: reverter o PR (pequeno reverte fácil), escrever o teste a partir do critério, não do código.</p>'],
   ['Revisor que afoga','<p>Comentários demais por PR, muitos de estilo ou falsos positivos. Impacto: o time passa a ignorar o bot, inclusive o achado certo. Detecção: taxa de comentários resolvidos sem mudança, comentários por PR, achados ignorados que viraram incidente. Recuperação: só severidade alta com evidência, teto por PR, regras de estilo movidas para o formatador/lint.</p>'],
   ['Laço que não converge','<p>A mesma correção errada, tentativa após tentativa; ou um teste instável que alterna vermelho e verde. Impacto: tempo e tokens gastos sem resultado. Detecção: tentativas por ticket, testes que mudam de resultado sem mudança de código. Recuperação: orçamento de tentativas, parada com relatório, quarentena de teste instável (lab Testes).</p>'],
   ['Custo operacional','<p>Tempo de CI por PR (mais PRs pequenos = mais execuções), manutenção do arquivo de instruções quando comandos mudam, calibração do filtro do revisor, atenção humana por PR. Monitore: linhas por PR, voltas por PR, CI vermelho por PR, comentários por PR e quantos foram aceitos, defeitos que escaparam por classe.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual arranjo preserva “nenhum defeito na main” com menos custo?',itens:[
   ['Atualizar a versão de patch de uma biblioteca de log, em 30 repositórios com suíte forte','Agente com verificação local + auto-merge com CI verde','Mudança mecânica, sem intenção de negócio; o que pode quebrar, a suíte pega.'],
   ['Nova regra de cancelamento de pedido, descrita em duas frases no ticket','Agente com verificação + PR pequeno + humano aprova + CI obrigatório','Requisito interpretável: só quem conhece a intenção confere a leitura.'],
   ['Refatorar um módulo legado sem nenhum teste','Primeiro testes de caracterização (humano ou agente), depois o agente; ou humano no comando','Sem teste, o laço não tem com o que fechar: verde não quer dizer nada.'],
   ['O bot de revisão posta 15 comentários por PR e o time parou de ler','Filtrar por severidade alta com evidência, teto por PR, estilo para o lint','O achado real precisa caber na atenção de quem lê.']]}]}],

passosCfg:{},
passos:[
 {titulo:'O laço: ler, editar, verificar, iterar',intro:'Ticket D: “arredondar o frete para cima em centavos”. Trecho de LacoAgente.java, que roda com <code>java LacoAgente.java &lt;pasta-do-repo&gt;</code> (JDK 21; o Agente é um stub, num sistema real seria a chamada ao modelo que aplica o diff).',passos:[
  {t:'1. Ler o contexto',d:'O arquivo de instruções diz o comando da suíte e as convenções; a busca mostra quem mais usa o símbolo. Tudo isso entra no contexto da 1ª tentativa.',code:`String contexto = Files.readString(repo.resolve("AGENTS.md"))
    + rodar(repo, "git", "grep", "-n", t.simbolo()).saida();   // quem mais usa o símbolo?`,foco:['ticket','contexto'],caminho:['ticket','contexto','agente']},
  {t:'2. Rodar um comando de verdade',d:'Verificar é executar. O código de saída do processo é o sinal; o log é o contexto da próxima volta.',code:`record Execucao(int codigo, String saida) {}

static Execucao rodar(Path repo, String... cmd) throws Exception {
  Process p = new ProcessBuilder(cmd).directory(repo.toFile()).redirectErrorStream(true).start();
  String saida = new String(p.getInputStream().readAllBytes());
  return new Execucao(p.waitFor(), saida);
}`,foco:['agente','testes'],caminho:['agente','testes']},
  {t:'3. Iterar com o fim do log',d:'Vermelho: o fim do log (onde fica o teste que falhou) vira feedback. Verde: o diff está pronto para virar PR. O for é o orçamento.',code:`static final int MAX_TENTATIVAS = 3;

static String resolver(Ticket t, Agente ag, Path repo) throws Exception {
  String contexto = Files.readString(repo.resolve("AGENTS.md"))
      + rodar(repo, "git", "grep", "-n", t.simbolo()).saida();
  String feedback = "";
  for (int i = 1; i <= MAX_TENTATIVAS; i++) {
    ag.editar(t, contexto, feedback);                  // o modelo propõe e aplica um diff
    Execucao r = rodar(repo, "./gradlew", "check");     // o comando vem do arquivo de instruções
    if (r.codigo() == 0) return "VERDE na tentativa " + i + "\\n" + rodar(repo, "git", "diff", "--stat").saida();
    feedback = ultimas(r.saida(), 40);                  // só o fim do log volta ao modelo
  }
  return "PARADO após " + MAX_TENTATIVAS + " tentativas; último erro:\\n" + feedback;
}`,foco:['agente','testes'],caminho:['agente','testes','agente'],tipo:'mid'},
  {t:'4. Saída: verde na 2ª, ou parada honesta',d:'Com um stub que acerta na 2ª tentativa e um repo de teste. Trocando MAX_TENTATIVAS para 1, o agente para e devolve o último erro, em vez de dizer “pronto”.',code:`$ java LacoAgente.java /tmp/repo-teste
VERDE na tentativa 2
 Frete.java | 2 ++
 1 file changed, 2 insertions(+)

# com MAX_TENTATIVAS = 1
PARADO após 1 tentativas; último erro:
FreteTest > arredonda FAILED
BUILD FAILED`,cfg:{iteracoes:1},foco:['agente','humano'],caminho:['agente','humano'],tipo:'mid'}]},
 {titulo:'O contexto que importa',intro:'Dois tickets em que o agente erra por falta de contexto, não de capacidade.',passos:[
  {t:'Arquivo de instruções curto',d:'Comandos que o agente não adivinha e regras que ele não deduz do código. Exemplo fictício de um AGENTS.md na raiz da loja-api.',code:`# loja-api: instruções para agentes e pessoas
## Comandos
- suíte completa: ./gradlew check     (roda os 3 módulos)
- um módulo:      ./gradlew :pedidos:test
## Convenções
- dinheiro: long em centavos; nunca double/float
- datas: sempre via Clock injetado
## Limites
- não editar migrations já aplicadas (pasta db/migration)
- PR: um assunto só, até ~200 linhas`,cfg:{instrucoes:true},foco:['contexto']},
  {t:'Sem instruções: o teste errado',d:'O agente roda o que adivinha: os testes do módulo que editou. As cópias da regra em checkout e relatorios ficam fora da verificação, e o PR chega ao CI vermelho.',code:`$ ./gradlew :pedidos:test     # o que o agente adivinhou
BUILD SUCCESSFUL
$ ./gradlew check             # o que o CI roda
> Task :checkout:test FAILED`,cfg:{instrucoes:false,busca:false},foco:['testes','ci'],caminho:['agente','testes','pr'],tipo:'fail'},
  {t:'Buscar antes de editar',d:'A regra de arredondamento está em três lugares. git grep acha as três antes da 1ª edição, e a mudança sai inteira.',code:`$ git grep -n "RoundingMode.CEILING"
pedidos/src/main/java/loja/pedidos/Frete.java:31:    ...
checkout/src/main/java/loja/checkout/Totais.java:58:    ...
relatorios/src/main/java/loja/relatorios/Fechamento.java:112:    ...`,cfg:{busca:true},foco:['contexto','agente']},
  {t:'Sem busca: uma cópia por volta',d:'Por padrão, o build para no primeiro módulo que falha (no Gradle, --continue muda isso; no Maven, --fail-at-end). Cada volta revela uma cópia: o ticket C precisa de 3 tentativas em vez de 1.',code:`tentativa 1: muda Frete.java        → :checkout:test FAILED
tentativa 2: muda Totais.java       → :relatorios:test FAILED
tentativa 3: muda Fechamento.java   → BUILD SUCCESSFUL`,cfg:{busca:false},foco:['agente','testes'],caminho:['agente','testes','agente'],tipo:'mid'}]},
 {titulo:'PR pequeno, revisor com severidade e evidência',intro:'O PR é a unidade de revisão. Trecho de Triagem.java (JDK 21), que filtra os achados brutos de um revisor automático antes de publicar.',passos:[
  {t:'Um ticket, um PR',d:'~60 linhas (ilustrativo) cabem numa leitura atenta. Quatro tickets juntos passam de 200: a aprovação vira “parece ok”, e o pedido ambíguo passa.',code:`$ git diff --stat main...ticket-cancelamento
 pedidos/src/main/java/loja/pedidos/Cancelamento.java     | 41 ++++++++++---
 pedidos/src/test/java/loja/pedidos/CancelamentoTest.java | 23 +++++++++
 2 files changed, 55 insertions(+), 9 deletions(-)`,cfg:{lote:1},foco:['pr','humano']},
  {t:'Achado com severidade e evidência',d:'Só publica o que é severidade alta E tem evidência (teste que falha, entrada que reproduz). Estilo vai para o formatador; palpite sem evidência não vira comentário.',code:`enum Severidade { BAIXA, MEDIA, ALTA }
record Achado(String arquivo, int linha, Severidade sev, String texto, String evidencia) {}

static final int MAX_COMENTARIOS = 5;

static List<Achado> triar(List<Achado> brutos) {
  return brutos.stream()
      .filter(a -> a.sev() == Severidade.ALTA)
      .filter(a -> a.evidencia() != null && !a.evidencia().isBlank())
      .limit(MAX_COMENTARIOS)
      .toList();
}`,cfg:{revisor:2},foco:['revisor']},
  {t:'Saída: 4 achados brutos, 1 comentário',d:'O “possível NPE” não tem evidência: fica fora (ou vira pergunta, não bloqueio). O que sobra tem linha e reprodução.',code:`$ java Triagem.java
Pagina.java:18 [ALTA] tamanho da página sem teto`,foco:['revisor','humano'],caminho:['pr','revisor','humano']},
  {t:'Verificar antes de corrigir',d:'Quem recebe o achado (agente ou pessoa) reproduz primeiro: um teste que falha pela razão apontada. Sem reprodução, o achado é hipótese e não justifica mudar código.',code:`@Test
void tamanhoDePaginaTemTeto() {
    var pagina = servico.listar(0, 100_000);
    assertEquals(100, pagina.tamanho());   // vermelho antes da correção, verde depois
}`,foco:['revisor','agente'],caminho:['revisor','agente'],tipo:'mid'}]},
 {titulo:'Humano no merge, CI como juiz',intro:'As duas últimas camadas: uma confere intenção, a outra confere execução. Regras de proteção de branch descritas como padrão, sem sintaxe de produto.',passos:[
  {t:'Política de merge',d:'Pseudoconfiguração (não é sintaxe de nenhuma ferramenta): o que precisa ser verdade para o botão de merge habilitar.',code:`# pseudoconfiguração
branch main:
  merge_exige:
    - ci: "./gradlew check" verde no commit final do PR
    - aprovacao: 1 pessoa que não é o autor do pedido
    - conversas: achados de severidade alta resolvidos
  push_direto: proibido (inclusive para agentes)`,cfg:{merge:1},foco:['humano','ci']},
  {t:'O que o humano lê',d:'Não é a sintaxe (o CI e o revisor cuidam). É a pergunta que ninguém mais responde: isto é o que foi pedido? Os testes cobrem o critério de aceite ou a leitura do agente?',code:`Ticket: "permitir cancelar pedido"
Diff:   cancelamento liberado para qualquer status
Teste:  cancela_pedidoEnviado_ok()   ← verde, e errado
Humano: "só pedido ainda não separado; o teste está afirmando o contrário"`,foco:['humano'],caminho:['revisor','humano','agente'],tipo:'mid'},
  {t:'CI obrigatório',d:'Ambiente limpo, mesmo comando da suíte, sem cache do laptop de ninguém. O laço local serve para chegar verde; o CI decide.',code:`$ ./gradlew check
> Task :pedidos:test
> Task :checkout:test
> Task :relatorios:test
BUILD SUCCESSFUL`,cfg:{merge:1},foco:['ci','main'],caminho:['humano','ci','main']},
  {t:'Auto-merge: onde cabe',d:'Mudança mecânica com suíte forte (atualização de patch, formatação). Para ticket com intenção de negócio, CI verde não basta.',code:`merge: { aprovacao_humana: false, ci_obrigatorio: true }   # só para a fila "mecânica"`,cfg:{merge:0},foco:['humano','ci'],tipo:'fail'}]}],

cenarios:[
 Q('O agente declara pronto sem rodar testes. O humano aprova (PRs pequenos) e o CI é opcional. O que acontece com o ticket D, cuja 1ª correção está errada?',['O humano pega na leitura','Vai para a main: correção plausível, errada, sem nenhum teste rodado','O revisor automático pega'],1,'O erro do ticket D só aparece executando. Sem teste no laço e sem CI obrigatório, nada executa antes do merge.',{titulo:'Pronto sem teste',situacao:'Verificação: nenhuma; humano aprova; CI opcional.',skill:'laco',setup:{verificar:0,merge:2},rotulo:'sem verificação',ate:P=>(P.c.escD||0)>=1,tempo:60,resultado:P=>`${P.c.escD||0} correção(ões) errada(s) na main; ${P.c.ok||0} entregues sem defeito.`,erros:['Achar que um PR legível garante que roda.','Confiar no revisor para achar erro de lógica que só aparece executando.']}),
 Q('Verificação com testes, mas só 1 tentativa por ticket. O que acontece com o ticket D?',['Vai para a main com o erro','Para e devolve um relatório ao humano: o teste ficou vermelho e não havia tentativa sobrando','O agente tenta para sempre'],1,'Com o teste no laço, o erro aparece. Sem orçamento para a 2ª tentativa, o comportamento certo é parar com relatório, não abrir PR vermelho nem dizer pronto.',{titulo:'Uma tentativa só',situacao:'Testes no laço; 1 tentativa.',skill:'laco',setup:{iteracoes:1},rotulo:'1 tentativa',ate:P=>(P.c.parados||0)>=1,tempo:60,resultado:P=>`${P.c.parados||0} parado(s) com relatório; ${P.c.escapes||0} defeito(s) na main.`,erros:['Achar que parar é falha do agente.','Aumentar o orçamento sem olhar por que o ticket precisou de mais voltas.']}),
 Q('Sem arquivo de instruções e sem busca, com testes no laço e CI obrigatório. O que acontece com o ticket C (regra copiada em 3 módulos)?',['O laço local pega as cópias','O PR chega ao CI vermelho: o agente só rodou os testes do módulo que editou, e as cópias ficaram','Ninguém pega'],1,'Sem instruções o agente roda o teste que adivinhou; sem busca não sabe das cópias. O CI, que roda a suíte toda, pega e devolve: uma volta evitável.',{titulo:'Às cegas',situacao:'Sem instruções; sem busca; CI obrigatório.',skill:'contexto',setup:{instrucoes:false,busca:false},rotulo:'às cegas',ate:P=>(P.c.ciRed||0)>=1,tempo:60,resultado:P=>`CI vermelho ${P.c.ciRed||0} vez(es); ${P.c.conv||0} violação(ões) de convenção produzida(s); ${P.c.retrab||0} volta(s) de PR.`,erros:['Achar que o agente “descobre” o comando certo sozinho em todo repo.','Achar que CI vermelho é barato: é uma volta inteira de PR.']}),
 Q('Mesmo repo, agora com instruções e sem busca, orçamento de 2 tentativas. E o ticket C?',['Resolve de primeira','O laço local pega uma cópia por volta (o build para no 1º módulo que falha) e o orçamento acaba antes da 3ª: para com relatório','Vai para a main'],1,'O teste certo salva da main, mas o contexto pobre custa voltas. Busca antes de editar faria a mudança inteira na 1ª tentativa.',{titulo:'Uma cópia por volta',situacao:'Instruções sim; busca não; 2 tentativas.',skill:'contexto',setup:{busca:false,iteracoes:2},rotulo:'sem busca',ate:P=>(P.c.parados||0)>=1,tempo:60,resultado:P=>`${P.c.parados||0} parado(s); ${P.c.vermelhoLocal||0} vermelho(s) local(is).`,erros:['Achar que teste dispensa busca: o teste revela uma cópia por vez.']}),
 Q('Quatro tickets por PR (~240 linhas), revisor filtrado, humano aprova e CI obrigatório. O que escapa?',['Nada: são três camadas','O pedido ambíguo (F): o humano aprova 240 linhas no olho, e só ele pegaria','A borda sem teste'],1,'O revisor filtrado ainda pega a borda e o CI pega o que tem teste. O que só a leitura humana pega depende de o PR caber na atenção.',{titulo:'PR gigante',situacao:'4 tickets por PR.',skill:'tamanho',setup:{lote:4},rotulo:'PR gigante',ate:P=>(P.c.escF||0)>=1,tempo:70,resultado:P=>`${P.c.escF||0} pedido(s) ambíguo(s) na main; ${P.c.olho||0} PR(s) aprovados no olho; ${Math.round(media(P,'linhasTot'))} linhas/PR.`,erros:['Achar que PR grande economiza revisão: concentra o custo e derruba a atenção.']}),
 Q('Revisor “comenta tudo”, 2 tickets por PR. O ticket E tem um endpoint paginado sem teto. O revisor encontra. O que acontece?',['O humano corrige','O achado fica enterrado entre ~7 comentários de estilo e palpite; o defeito vai para a main','O revisor bloqueia o merge'],1,'Achar e ser lido são coisas diferentes. Com ruído alto, o comentário certo perde para a fadiga.',{titulo:'Revisor barulhento',situacao:'Revisor sem filtro; 2 tickets/PR.',skill:'revisor',setup:{revisor:1,lote:2},rotulo:'revisor barulhento',ate:P=>(P.c.escE||0)>=1,tempo:70,resultado:P=>`${P.c.enterrados||0} achado(s) real(is) enterrado(s); ${fm(media(P,'coment'))} comentários/PR; ${P.c.escE||0} borda(s) na main.`,erros:['Medir o revisor por quantos comentários ele faz.','Pedir “seja mais detalhado” ao revisor que já afoga.']}),
 Q('Revisor desligado, 2 tickets por PR, humano aprova e CI obrigatório. E o ticket E?',['O CI pega','Vai para a main: não há teste, e a borda passa numa leitura humana de 120 linhas','O humano sempre pega'],1,'Classe de defeito local e sem teste é onde o revisor automático rende. Sem ele, depende de alguém notar linha por linha.',{titulo:'Sem revisor',situacao:'Revisor desligado; 2 tickets/PR.',skill:'revisor',setup:{revisor:0,lote:2},rotulo:'sem revisor',ate:P=>(P.c.escE||0)>=1,tempo:70,resultado:P=>`${P.c.escE||0} borda(s) sem teto na main; ${P.c.ok||0} entregues sem defeito.`,erros:['Achar que o CI pega o que não tem teste.']}),
 Q('Auto-merge com CI verde. Tudo no laço está saudável. O que acontece com o ticket F (“permitir cancelar pedido”)?',['O CI pega','Vai para a main: o agente leu “qualquer status” e escreveu testes que concordam; o CI aprova a coisa errada, bem feita','O revisor automático pega'],1,'CI confere execução, não intenção. Sem humano no merge, o requisito mal lido passa verde.',{titulo:'Auto-merge',situacao:'Sem humano no merge; CI obrigatório.',skill:'merge',setup:{merge:0},rotulo:'auto-merge',ate:P=>(P.c.escF||0)>=1,tempo:60,resultado:P=>`${P.c.escF||0} pedido(s) ambíguo(s) entregue(s) na leitura errada; CI vermelho ${P.c.ciRed||0} vez(es).`,erros:['Achar que teste verde valida o requisito.','Usar auto-merge fora da fila de mudanças mecânicas.']})],

skills:[
 {id:'laco',nome:'O laço: verificação executável e orçamento de tentativas',curto:'Laço',
  main:Q('Verificação “nenhuma”, CI opcional. O que o palco mostra a cada ciclo de 6 tickets?',['Nada de errado','Uma correção errada (ticket D) na main','Tickets parados'],1,'Sem execução antes do merge, o erro que só aparece rodando passa.',{setup:{verificar:0,merge:2},rotulo:'sem verificação',ate:P=>(P.c.escD||0)>=1,tempo:60,resultado:P=>`${P.c.escD||0} correção(ões) errada(s) na main.`}),
  nar:Q('No laço de um agente de código, o que fecha uma volta?',['O modelo dizer que terminou','O resultado de um comando executado (código de saída e log), lido antes da próxima edição','A revisão humana'],1,'Executar e ler o resultado.'),
  devil:Q('Então basta dar muitas tentativas, certo? Com 50 ele sempre chega ao verde.',['Certo','Não: tentativa custa tempo e tokens, e um ticket que não converge em poucas voltas costuma precisar de contexto ou de uma pessoa; pare com relatório','Certo, e sem relatório'],1,'Orçamento + parada honesta.'),
  explica:'O agente de código só sabe que acertou quando <b>executa</b> algo que o repo considera verificação (testes, build, lint) e lê o resultado. Ponha esse comando dentro do laço: vermelho → o fim do log vira feedback → nova edição. Limite as tentativas. Ao esgotar, o agente <b>para e devolve um relatório</b> (o que tentou, último erro) a uma pessoa, em vez de abrir PR vermelho ou dizer “pronto”.',
  reteste:Q('O ticket ficou vermelho 3 vezes e o orçamento é 3. Melhor saída?',['Abrir o PR assim mesmo','Parar e devolver relatório com o último erro e o que foi tentado','Desligar o teste que falha'],1,'Parada honesta.'),
  tarefa:{texto:'O CI desta equipe está fora do ar (CI opcional). Entregue <b>6 tickets</b> sem defeito na main e <b>sem nenhum parado</b>.',setup:{verificar:0,iteracoes:1,merge:2},restricao:c=>c.merge===2,check:P=>(P.c.ok||0)>=6&&!(P.c.escapes)&&!(P.c.parados),dica:'Quem executa alguma coisa antes do merge? E quantas voltas o ticket mais difícil precisa? Reinicie o palco depois de ajustar.',ok:'O laço executa a suíte, itera com o log e tem orçamento para o ticket difícil: o PR nasce verde mesmo sem CI.'}},
 {id:'contexto',nome:'Contexto: arquivo de instruções e busca no código',curto:'Contexto',
  main:Q('Sem instruções e sem busca, CI obrigatório. O que aparece?',['Nada','CI vermelho (cópias da regra) e convenção de dinheiro violada','Só tickets parados'],1,'O agente roda o teste errado e não vê as cópias.',{setup:{instrucoes:false,busca:false},rotulo:'às cegas',ate:P=>(P.c.ciRed||0)>=1,tempo:60,resultado:P=>`CI vermelho ${P.c.ciRed||0}; ${P.c.conv||0} violação(ões) de convenção.`}),
  nar:Q('O que um arquivo de instruções do repo deve ter, antes de tudo?',['A história do projeto','Os comandos de build e teste e as regras que não dá para deduzir do código','O prompt inteiro do agente'],1,'Comandos e convenções.'),
  devil:Q('Com a suíte certa no laço, a busca é desnecessária: o teste acha as cópias, certo?',['Certo','Acha uma por volta (o build para no 1º módulo que falha) e só as que têm teste; busca acha todas antes e economiza tentativas','Certo, e mais barato'],1,'Teste é rede; busca é mapa.'),
  explica:'Muito erro de agente de código é falta de contexto, não de capacidade. O <b>arquivo de instruções</b> dá o que ele não adivinha: o comando da suíte inteira e as convenções (dinheiro em centavos). A <b>busca</b> antes de editar acha quem usa o símbolo e onde a regra se repete, para a mudança sair inteira na 1ª tentativa. O teste continua sendo a rede, mas com contexto pobre ele só revela um problema por volta.',
  reteste:Q('O agente usou double para um valor monetário, e os testes passaram. O que faltou?',['Mais tentativas','A convenção no arquivo de instruções (e, melhor ainda, uma regra automática que a cheque)','Um revisor mais detalhado'],1,'Regra explícita, de preferência executável.'),
  tarefa:{texto:'Orçamento apertado: <b>no máximo 2 tentativas</b> por ticket. Entregue <b>6 tickets</b> sem defeito na main, <b>sem parados</b>, <b>sem CI vermelho</b> e <b>sem nenhuma violação de convenção</b>.',setup:{instrucoes:false,busca:false,iteracoes:2},restricao:c=>c.iteracoes<=2&&c.merge===1,check:P=>(P.c.ok||0)>=6&&!(P.c.escapes)&&!(P.c.parados)&&!(P.c.ciRed)&&!(P.c.conv),dica:'O que o agente não tem como adivinhar sobre este repo? E onde mais a regra de frete aparece? Reinicie o palco.',ok:'Com o comando e as convenções do repo e um mapa de onde a regra mora, a mudança sai inteira e verde na primeira ou segunda volta.'}},
 {id:'tamanho',nome:'Tamanho da mudança e PRs pequenos',curto:'PR pequeno',
  main:Q('Quatro tickets por PR. O que escapa?',['Nada','O pedido ambíguo: o humano aprova 240 linhas no olho','A correção errada'],1,'Atenção humana não escala com o diff.',{setup:{lote:4},rotulo:'PR gigante',ate:P=>(P.c.escF||0)>=1,tempo:70,resultado:P=>`${P.c.escF||0} ambíguo(s) na main; ${P.c.olho||0} aprovado(s) no olho.`}),
  nar:Q('Por que PR pequeno ajuda a revisão humana?',['Porque o CI roda mais rápido','Porque cabe numa leitura atenta: dá para perguntar “é isso que foi pedido?” linha a linha','Porque tem menos testes'],1,'Atenção.'),
  devil:Q('Então 1 PR por linha alterada é o ideal, certo?',['Certo','Não: cada PR tem custo fixo (CI, contexto do revisor); o alvo é um assunto por PR, pequeno o bastante para uma leitura atenta','Certo, sem custo'],1,'Um assunto, não uma linha.'),
  explica:'Agente produz diff rápido; quem paga o tamanho é quem revisa. Um assunto por PR, pequeno o bastante para uma leitura atenta (centenas de linhas no máximo, como ordem de grandeza ilustrativa), mantém a pergunta “isto é o que foi pedido?” viável. PR pequeno também reverte e bissecta fácil. O custo é mais PRs: mais execuções de CI e mais trocas de contexto.',
  reteste:Q('O agente resolveu 4 tickets relacionados de uma vez. Melhor forma de entregar?',['1 PR com tudo','PRs separados por assunto, em sequência (empilhados se dependem um do outro)','Merge direto'],1,'Um assunto por PR.'),
  tarefa:{texto:'Entregue <b>6 tickets</b> sem defeito na main e com <b>nenhum PR aprovado no olho</b>.',setup:{lote:4},restricao:c=>c.merge===1,check:P=>(P.c.ok||0)>=6&&!(P.c.escapes)&&!(P.c.olho),dica:'O que a pessoa que aprova consegue ler com atenção? Reinicie o palco.',ok:'O PR coube na atenção de quem aprova, e a leitura errada do pedido foi pega antes da main.'}},
 {id:'revisor',nome:'Revisão automática: o que pega, ruído, severidade e evidência',curto:'Revisor',
  main:Q('Revisor “comenta tudo”, 2 tickets por PR. O endpoint sem teto de paginação chega à main?',['Não, o revisor pega','Sim: o achado existe mas fica enterrado no ruído','O CI pega'],1,'Achar ≠ ser lido.',{setup:{revisor:1,lote:2},rotulo:'barulhento',ate:P=>(P.c.escE||0)>=1,tempo:70,resultado:P=>`${P.c.enterrados||0} achado(s) enterrado(s); ${fm(media(P,'coment'))} comentários/PR.`}),
  nar:Q('Que tipo de defeito um revisor automático costuma pegar bem?',['Requisito mal entendido','Padrões locais no diff: borda sem tratamento, limite ausente, recurso não fechado, convenção violada','Regressão em outro módulo'],1,'Local e de padrão.'),
  devil:Q('Então ligue o revisor no máximo e aplique toda sugestão automaticamente, certo?',['Certo','Não: falsos positivos viram mudança desnecessária ou bug; filtre por severidade, exija evidência e verifique antes de corrigir','Certo, ele sabe mais'],1,'Achado é hipótese até reproduzir.'),
  explica:'O revisor automático rende em defeitos <b>locais e sem teste</b>: borda, limite, recurso, convenção. Ele erra por <b>falso positivo</b> e por <b>ruído</b> (estilo, palpite). Ruído tem custo: acima de um punhado de comentários por PR, o real é ignorado. Publique só <b>severidade alta com evidência</b> (linha + reprodução), com teto por PR, e mande estilo para o formatador. Quem recebe o achado <b>verifica</b> (teste que falha) antes de mudar código.',
  reteste:Q('O revisor aponta “possível NPE” sem caso que reproduza. O que fazer?',['Corrigir já','Tentar reproduzir com um teste; se não reproduz, registrar como pergunta e seguir','Ignorar o revisor para sempre'],1,'Verificar o achado.'),
  tarefa:{texto:'O time trabalha com <b>2 tickets por PR</b>. Entregue <b>6 tickets</b> sem defeito na main com <b>no máximo 2 comentários por PR</b> em média.',setup:{revisor:0,lote:2},restricao:c=>c.lote===2&&c.merge===1,check:P=>(P.c.ok||0)>=6&&!(P.c.escapes)&&media(P,'coment')<=2,dica:'Quem pega uma borda que nenhum teste cobre? E o que faz um comentário certo ser lido? Reinicie o palco.',ok:'O revisor publica só o que é grave e reproduzível: a borda foi pega, e o comentário foi lido porque estava sozinho.'}},
 {id:'merge',nome:'Humano no merge e CI como juiz',curto:'Merge',
  main:Q('Auto-merge com CI verde. O que escapa?',['Nada','O pedido ambíguo: testes verdes que concordam com a leitura do agente','A correção errada'],1,'CI não lê intenção.',{setup:{merge:0},rotulo:'auto-merge',ate:P=>(P.c.escF||0)>=1,tempo:60,resultado:P=>`${P.c.escF||0} ambíguo(s) na main.`}),
  nar:Q('O que o CI obrigatório garante que o laço local não garante?',['Que o requisito está certo','Que a suíte passou num ambiente limpo, no commit que vai entrar, independentemente de quem diz que rodou','Que não há bug'],1,'Juiz neutro.'),
  devil:Q('Com humano aprovando, CI obrigatório é redundante, certo?',['Certo','Não: o humano lê intenção, não executa; o que não rodou localmente (ou rodou só em parte) só o CI pega','Certo, se o PR for pequeno'],1,'Camadas diferentes.'),
  explica:'Duas camadas finais com papéis distintos. <b>CI obrigatório</b>: executa a suíte e o build num ambiente limpo, no commit final; não aceita “rodei aqui”, de agente ou de pessoa. <b>Humano no merge</b>: confere intenção (“é isso que foi pedido?”) e responde pela mudança. Auto-merge cabe para mudanças mecânicas com suíte forte; para ticket com intenção de negócio, CI verde não basta.',
  reteste:Q('Uma fila só de atualizações de patch de dependências, suíte forte. Merge?',['Humano lendo cada uma','Auto-merge com CI obrigatório é razoável aqui','Sem CI'],1,'Mecânico × intenção.'),
  tarefa:{texto:'O agente desta equipe só compila (sem testes no laço). Entregue <b>6 tickets</b> sem defeito na main.',setup:{verificar:1,merge:0},restricao:c=>c.verificar<=1,check:P=>(P.c.ok||0)>=6&&!(P.c.escapes),dica:'Que camada executa a suíte se o agente não executa? E quem confere o que o pedido quis dizer? Reinicie o palco.',ok:'O CI executou o que o agente não executou, e uma pessoa conferiu a intenção: as duas camadas pegaram o que só elas pegam.'}}],

diagnostico:[
 Q('Um agente de código diz “pronto”. Qual a melhor evidência de que está?',['A explicação dele','O resultado da suíte do repo executada (e o CI verde)','O tamanho do diff','Não sei'],1,'',{skill:'laco'}),
 Q('O agente roda “mvn test” num repo que usa outro comando e um perfil de integração. O que resolve na raiz?',['Mais tentativas','Arquivo de instruções do repo com os comandos certos','Um modelo maior','Não sei'],1,'',{skill:'contexto'}),
 Q('Por que PRs pequenos importam mais com agentes?',['Porque o agente não consegue fazer PR grande','Porque o agente gera diff rápido e a atenção de quem revisa é o gargalo','Porque o CI cobra por linha','Não sei'],1,'',{skill:'tamanho'}),
 Q('O bot de revisão posta 12 comentários por PR. Melhor ajuste?',['Ignorar o bot','Só severidade alta com evidência, teto por PR, estilo para o lint','Pedir mais detalhes','Não sei'],1,'',{skill:'revisor'}),
 Q('Testes verdes e CI verde. O que ainda pode estar errado?',['Nada','O requisito: os testes podem confirmar a leitura errada do pedido','Só a formatação','Não sei'],1,'',{skill:'merge'})],

final:{pergunta:Q('Pane geral: agente sem instruções nem busca, só compila, 1 tentativa, 4 tickets por PR, revisor comentando tudo. Humano aprova e CI é obrigatório. Por onde começar?',['Trocar de modelo','Contexto (instruções + busca), testes no laço com orçamento, PR pequeno e revisor filtrado por severidade e evidência','Desligar o revisor e aumentar as tentativas'],1,'Cada defeito vem de uma camada mal configurada, não do modelo.',{setup:{instrucoes:false,busca:false,verificar:1,iteracoes:1,lote:4,revisor:1,merge:1},rotulo:'pane geral',tempo:4}),
 tarefa:{texto:'Política do time: <b>humano aprova e CI obrigatório</b>, e no máximo <b>2 tentativas</b> por ticket. Entregue <b>8 tickets</b> sem defeito na main, <b>sem parados</b>, <b>sem CI vermelho</b> (o PR chega verde) e <b>sem violar convenção</b>.',setup:{instrucoes:false,busca:false,verificar:1,iteracoes:1,lote:4,revisor:1,merge:1},restricao:c=>c.merge===1&&c.iteracoes<=2,
  check:P=>(P.c.ok||0)>=8&&!(P.c.escapes)&&!(P.c.parados)&&!(P.c.ciRed)&&!(P.c.conv),dica:'Quatro frentes: o que o agente sabe do repo, o que ele executa antes do PR, quanto cada PR pede de atenção, e se o achado do revisor é lido. Reinicie o palco depois de ajustar.',ok:'Contexto certo, laço verificado, PR que cabe na leitura e revisor que fala pouco e com evidência: o CI só confirma, e a pessoa confere a intenção.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · O agente que sempre entregava verde',partes:[['Cenário.','Um time adotou agentes para tickets de backlog. Os PRs vinham com testes novos e CI verde. Dois meses depois, o suporte notou regras de negócio “quase certas” em produção.'],['Diagnóstico.','O agente escrevia os testes a partir da própria leitura do ticket. Verde confirmava a leitura. A revisão humana tinha virado carimbo em PRs de 600+ linhas.','mid'],['Solução.','Critério de aceite escrito no ticket antes (vira teste que o agente não pode editar), um assunto por PR, e o revisor humano instruído a ler primeiro os testes. Métrica: defeitos de requisito por mês.','mid']]},
  {q:'Case 2 · O bot que ninguém lia',partes:[['Cenário.','O revisor automático postava em média 14 comentários por PR (ilustrativo). Em uma semana, um achado real sobre consulta sem limite foi marcado como resolvido sem mudança e virou incidente.'],['Solução.','Severidade mínima alta, exigência de evidência (linha + entrada que reproduz), teto de 5 por PR, regras de estilo movidas para o formatador. A taxa de comentários aceitos virou a métrica do bot, não o volume.','mid']]},
  {q:'Case 3 · O repo sem manual',partes:[['Cenário.','O agente rodava o comando de teste do módulo e abria PR. O CI rodava a suíte com perfil de integração e devolvia metade dos PRs.'],['Solução.','Arquivo de instruções com o comando da suíte completa e o do módulo, e a convenção de dinheiro. Depois, um teste de arquitetura que falha com double em campo monetário: a convenção virou verificação.','mid']]},
  {q:'Case 4 · Auto-merge onde cabe',partes:[['Cenário.','Um time queria auto-merge em tudo para “aproveitar o agente”.'],['Solução.','Duas filas: mecânica (atualização de patch, formatação, regeneração de cliente) com auto-merge e CI obrigatório; comportamento, com humano. A fila mecânica concentrava a maior parte dos PRs e quase nenhum risco de intenção.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['“Pronto” sem executar','Opinião, não evidência. O laço fecha com o resultado de um comando.'],
  ['Teste do módulo no lugar da suíte','Verde local, vermelho no CI. Ponha o comando da suíte no arquivo de instruções.'],
  ['Editar sem buscar','Mudança pela metade; o teste revela uma cópia por volta, se houver teste.'],
  ['PR grande','Atenção humana cai; a pergunta “é isso que foi pedido?” deixa de ser feita.'],
  ['Revisor sem filtro','O achado real se perde no ruído. Severidade, evidência e teto.'],
  ['Aplicar sugestão sem verificar','Falso positivo vira mudança de código. Reproduza antes.'],
  ['Auto-merge em ticket de negócio','CI verde confere execução, não intenção.']]},
  {tipo:'tabela',titulo:'Sinais para monitorar',head:['Sinal','O que indica'],rows:[['Tentativas por ticket (média e cauda)','Contexto pobre ou ticket mal definido'],['CI vermelho por PR','O laço local não roda o que o CI roda'],['Linhas por PR','Risco de aprovação no olho'],['Comentários do revisor por PR e % aceitos','Ruído × utilidade do bot'],['Defeitos que escaparam, por classe','Qual camada está faltando']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','laço ler → editar → verificar → iterar · código de saída e log · orçamento e parada com relatório'],['Contexto','arquivo de instruções · busca no código · convenção que vira verificação'],['Entrega','um assunto por PR · revisor com severidade, evidência e teto · verificação de achado'],['Decisão','humano no merge (intenção) · CI obrigatório (execução) · auto-merge só para o mecânico']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Segurança de agentes” (permissões, sandbox, o que o agente pode executar)','Lab “Avaliação de agentes” (medir o agente de código pelo estado final, várias execuções)','Lab “SDD” (critérios de aceite que viram testes antes do agente)','Lab “Hooks de agentes” (formatar, compilar e bloquear nos pontos de decisão)','Lab “CI/CD e deploy seguro” (do merge à produção)']},
 {tipo:'lista',titulo:'Glossário',itens:['<b>Laço do agente de código</b>: ler, editar, executar verificação, ler o resultado, repetir.','<b>Arquivo de instruções</b>: comandos, convenções e limites do repo, versionados na raiz.','<b>Verificação executável</b>: comando cujo código de saída diz se está pronto.','<b>Parada com relatório</b>: encerrar ao fim do orçamento contando o que foi tentado e o último erro.','<b>Falso positivo</b>: achado do revisor que não é problema.','<b>Severidade</b>: gravidade do achado; filtra o que vira comentário.','<b>Evidência</b>: linha + entrada ou teste que reproduz o achado.','<b>CI obrigatório</b>: suíte verde num ambiente limpo como condição de merge.']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://www.anthropic.com/engineering/building-effective-agents">Anthropic · Building effective agents</a>','<a href="https://arxiv.org/abs/2310.06770">Jimenez et al. · SWE-bench: Can Language Models Resolve Real-World GitHub Issues? (arXiv 2310.06770)</a>','<a href="https://agents.md/">AGENTS.md · formato aberto de arquivo de instruções para agentes</a>','<a href="https://google.github.io/eng-practices/review/developer/small-cls.html">Google Engineering Practices · Small CLs</a>','<a href="https://google.github.io/eng-practices/review/reviewer/standard.html">Google Engineering Practices · The Standard of Code Review</a>','<a href="https://docs.gradle.org/current/userguide/command_line_interface.html">Gradle · Command-line interface (--continue)</a>']}]
};
})();
