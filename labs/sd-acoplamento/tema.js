/* Tema: Coupling, cohesion e service boundaries (trilha System Design Engineering, parte 1). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- simulação ----------
 Token = transferência, evento ou mudança de produto. Determinístico: não há sorteio.
 Simplificação: "Extrato" representa qualquer serviço que lê dados de Contas/Transferências. */
function tx(P){const c=P.cfg,s=P.s;s.n++;
 P.send('app','trf','ok',()=>{
  if(c.limFora){
   if(c.limFailOpen){P.count('sem');P.log('sem-limite');P.send('trf','lim','fail');debita(P,true)}
   else{P.send('trf','lim','blocked');P.count('recLim');P.log('recusada',{motivo:'limites indisponível'});P.send('trf','app','mid');P.win('tx','mid')}
   return}
  P.send('trf','lim','ok',()=>P.send('lim','trf','ok',()=>debita(P,false)))})}
function debita(P,semLim){const c=P.cfg,s=P.s;
 P.send('trf','cta','ok',()=>P.send('cta','dbc','ok',()=>{
  if(c.cadeiaSync){
   if(c.extFora){P.send('trf','ext','fail');P.count('falExt');P.count('fal');P.log('abortada',{motivo:'extrato fora (cadeia síncrona)'});P.send('trf','app','fail');P.win('tx','fail');return}
   P.send('trf','ext','ok',()=>processa(P));fim(P,semLim);return}
  fim(P,semLim);P.send('trf','bus','mid',()=>{s.pend++;P.log('evento-publicado')})}))}
function fim(P,semLim){P.count('ok');P.send('trf','app',semLim?'fail':'ok');P.win('tx',semLim?'fail':'ok')}
function processa(P){const c=P.cfg,s=P.s;
 const quebraContrato=!c.contrato&&c.mudaSchema,quebraDados=c.sharedDb&&c.mudaSchema;
 const fimExt=()=>{if(quebraContrato||quebraDados){P.count('quebra');P.flash('ext','alert');P.log('leitura-quebrada',{causa:quebraDados?'schema do banco compartilhado':'evento expõe entidade interna'})}else{s.extOk++}};
 if(c.sharedDb)P.send('ext','dbc',quebraDados?'fail':'ok',fimExt);else fimExt()}
function mudanca(P){const c=P.cfg,s=P.s;
 const times=c.porCamada?3:1,deploys=1+(c.sharedDb?1:0)+(c.contrato?0:1);
 s.ultTimes=times;s.ultDeploys=deploys;P.count('mud');P.log('mudanca',{times,deploys});
 P.send('times','trf',times>1||deploys>1?'mid':'ok')}

const palco={
 nodes:[
  {id:'lim',label:'Limites',x:.36,y:.16},{id:'cta',label:'Contas',x:.62,y:.16},
  {id:'app',label:'App',x:.1,y:.5},{id:'trf',label:'Transfer.',x:.36,y:.5},{id:'dbc',label:'Dados',x:.88,y:.5},
  {id:'times',label:'Times',x:.1,y:.84},{id:'bus',label:'Eventos',x:.36,y:.84},{id:'ext',label:'Extrato',x:.62,y:.84}],
 edges:[{from:'app',to:'trf'},{from:'trf',to:'lim'},{from:'trf',to:'cta'},{from:'cta',to:'dbc'},
  {from:'trf',to:'ext',dash:true,show:c=>c.cadeiaSync},{from:'trf',to:'bus',show:c=>!c.cadeiaSync},{from:'bus',to:'ext',show:c=>!c.cadeiaSync},
  {from:'ext',to:'dbc',dash:true,show:c=>c.sharedDb},{from:'times',to:'trf',dash:true}],
 defaults:{tps:3,cadeiaSync:false,extFora:false,limFora:false,limFailOpen:false,sharedDb:false,mudaSchema:false,contrato:true,porCamada:false,mudancas:2},
 controls:[
  {type:'range',key:'tps',label:'Transferências (ritmo)',min:1,max:8},
  {type:'toggle',key:'cadeiaSync',label:'Extrato atualizado por',onTxt:'chamada síncrona',offTxt:'evento'},
  {type:'toggle',key:'extFora',label:'Extrato fora do ar'},
  {type:'toggle',key:'limFora',label:'Limites fora do ar'},
  {type:'toggle',key:'limFailOpen',label:'Se Limites cair',onTxt:'aprova sem checar',offTxt:'recusa'},
  {type:'toggle',key:'sharedDb',label:'Dados',onTxt:'banco compartilhado',offTxt:'banco por serviço'},
  {type:'toggle',key:'mudaSchema',label:'Contas muda o modelo interno'},
  {type:'toggle',key:'contrato',label:'API/evento publicado',onTxt:'contrato versionado',offTxt:'entidade interna'},
  {type:'toggle',key:'porCamada',label:'Times organizados',onTxt:'por camada técnica',offTxt:'por capacidade'},
  {type:'range',key:'mudancas',label:'Mudanças de produto/min',min:0,max:6}],
 presets:[
  {label:'Cadeia síncrona + Extrato fora',cfg:{cadeiaSync:true,extFora:true}},
  {label:'Banco compartilhado + mudança de schema',cfg:{sharedDb:true,mudaSchema:true}},
  {label:'Evento com entidade interna',cfg:{contrato:false,mudaSchema:true}},
  {label:'Limites fora, aprova sem checar',cfg:{limFora:true,limFailOpen:true}},
  {label:'Monólito distribuído completo',cfg:{cadeiaSync:true,extFora:true,sharedDb:true,mudaSchema:true,contrato:false,porCamada:true,mudancas:4}}],
 counters:[
  {key:'ok',label:'Transferências ok'},
  {key:'fal',label:'Falhas por dependência',tone:'fail'},
  {key:'sem',label:'Sem checar limite',tone:'fail'},
  {key:'quebra',label:'Leituras quebradas',tone:'fail'},
  {key:'pendC',label:'Extrato pendente',get:P=>String(P.s.pend||0),dep:['ok'],tone:'mid'},
  {key:'coord',label:'Por mudança',get:P=>P.s.ultTimes?P.s.ultTimes+' time(s) · '+P.s.ultDeploys+' deploy(s)':'—',dep:['mud']}],
 windows:[{key:'tx',label:'Últimas transferências',size:10}],
 legend:[['ok','sucesso / evento entregue'],['mid','evento em trânsito, recusa ou coordenação extra'],['fail','falha por acoplamento ou risco'],['mute','barrada']],
 configNome:'arquitetura (simulação)',
 init(){return {n:0,pend:0,extOk:0,ultTimes:0,ultDeploys:0}},
 tick(P){const c=P.cfg,s=P.s;P.every('tx',3/c.tps,()=>tx(P));
  if(c.mudancas>0)P.every('mud',60/c.mudancas/5,()=>mudanca(P));
  if(!c.cadeiaSync&&!c.extFora&&s.pend>0)P.every('drena',.45,()=>{s.pend--;P.send('bus','ext','ok',()=>processa(P))})},
 paint(P){const c=P.cfg,s=P.s;
  P.node('app',{st:'idle',sub:s.n+' pedidos'});
  P.node('trf',{st:'on',sub:c.cadeiaSync?'chama 3 serviços':'chama 2 + evento'});
  P.node('lim',{st:c.limFora?'off':'on',sub:c.limFora?(c.limFailOpen?'fora · aprova':'fora · recusa'):'síncrono'});
  P.node('cta',{st:c.mudaSchema?'mid':'on',sub:c.mudaSchema?'modelo v2':'modelo v1'});
  P.node('dbc',{st:c.sharedDb?(c.mudaSchema?'alert':'mid'):'on',sub:c.sharedDb?'compartilhado':'só Contas'});
  P.node('bus',{st:c.cadeiaSync?'off':s.pend?'mid':'on',sub:c.cadeiaSync?'sem uso':s.pend+' na fila'});
  P.node('ext',{st:c.extFora?'off':P.c.quebra?'alert':'on',sub:c.extFora?'fora':c.sharedDb?'lê tabela alheia':'projeção própria'});
  P.node('times',{st:c.porCamada?'mid':'on',sub:c.porCamada?'front·back·DBA':'1 time/capac.'})},
 configText(c){return ['# Fronteiras e contratos (simulação didática)',
  'transferencias:',
  '  limites: sincrono            # decisão depende da resposta',
  '  se_limites_indisponivel: '+(c.limFailOpen?'aprovar   # risco!':'recusar'),
  '  extrato: '+(c.cadeiaSync?'sincrono    # acoplamento temporal':'evento      # TransferenciaEfetivada'),
  'contas:',
  '  modelo_interno: '+(c.mudaSchema?'v2  # coluna renomeada':'v1'),
  '  dados: '+(c.sharedDb?'banco_compartilhado  # Extrato lê a tabela de Contas':'banco_proprio  # Extrato mantém projeção'),
  'contrato_publicado: '+(c.contrato?'versionado   # schema próprio, evolução compatível':'entidade_interna  # vaza o modelo'),
  'organizacao: '+(c.porCamada?'por_camada    # front, backend, DBA':'por_capacidade  # time de Transferências ponta a ponta'),
  '# disponibilidade (hipótese 99,9% cada) do caminho síncrono: '+(c.cadeiaSync?'0,999^3 ≈ 99,7%':'0,999^2 ≈ 99,8%')].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`${P.c.ok||0} transferência(s) concluídas.`);
  if(P.c.falExt)t.push(`<b>${P.c.falExt}</b> abortadas porque o Extrato estava fora: acoplamento temporal.`);
  if(P.c.recLim)t.push(`${P.c.recLim} recusadas com Limites fora: dependência síncrona <i>necessária</i>, com política explícita.`);
  if(P.c.sem)t.push(`<b>${P.c.sem}</b> aprovadas sem checar limite.`);
  if(P.c.quebra)t.push(`<b>${P.c.quebra}</b> leitura(s) do Extrato quebraram com a mudança interna de Contas.`);
  if(s.pend)t.push(`${s.pend} evento(s) aguardando o Extrato: consistência eventual.`);
  if(s.ultTimes)t.push(`Cada mudança de produto exige <b>${s.ultTimes}</b> time(s) e <b>${s.ultDeploys}</b> deploy(s) coordenados.`);
  return t.join(' ')}
};

const fl=rows=>rows.map(r=>({t:r[0],d:r[1],foco:r[2],caminho:r[3],tipo:r[4],code:r[5]}));

window.TEMA={
id:'sd-acoplamento',titulo:'Coupling, cohesion e service boundaries',curto:'SD: acoplamento',alvo:4,
premissa:'Nível assumido: dev backend intermediário que já viu microsserviços e DDD por alto. Domínio: Banco Aurora (fictício). Serviços, times e números são hipotéticos.',
palco,
inicio:{titulo:'Separar em serviços não separa o acoplamento',
 lead:'Dividir um sistema em vários deploys só ajuda se as partes puderem mudar, falhar e escalar com independência. Quando um serviço não sobe sem o outro, lê a tabela do outro ou exige release conjunto, você tem um monólito distribuído: os custos da rede sem os benefícios da separação.',
 pontos:[['Cinco acoplamentos','Temporal (os dois precisam estar no ar ao mesmo tempo), de runtime (um depende da resposta do outro), de deploy (sobem juntos), de dados (compartilham schema) e organizacional (mudança exige vários times).'],
  ['Coesão','O que muda junto fica junto. Uma fronteira boa agrupa regras e dados de uma mesma capacidade de negócio.'],
  ['Bounded context','Fronteira onde um modelo e sua linguagem são consistentes. “Conta” em Contas não é a mesma coisa que “conta” no Extrato.'],
  ['Contrato','O que você publica (API ou evento) precisa ser estável e versionado; a entidade interna, não.'],
  ['Prova deste lab','Diagnosticar por que uma arquitetura de quatro serviços se comporta como um monólito distribuído e corrigi-la sem esconder dependências necessárias.']]},
labIntro:'Tokens são transferências (App → Transferências), eventos (Eventos → Extrato) e mudanças de produto (Times → Transferências). Mexa nas decisões e observe falhas, leituras quebradas e quantos times/deploys cada mudança exige.',

context:[
 {titulo:'Quatro serviços, um sistema só',cfg:{cadeiaSync:true,sharedDb:true,contrato:false,porCamada:true,mudancas:4},
  texto:'Transferências chama Limites, Contas e Extrato em série. Extrato lê a tabela de Contas no mesmo banco. Times organizados por camada. No caminho feliz, tudo funciona.',olhe:'o contador “Por mudança”: cada mudança de produto precisa de 3 times e 3 deploys.',foco:['trf','dbc','times']},
 {titulo:'Extrato cai e leva as transferências',cfg:{cadeiaSync:true,extFora:true,sharedDb:true,contrato:false},
  texto:'O Extrato não precisa responder para o dinheiro se mover, mas está no caminho síncrono. Ele cai e as transferências abortam. Isso é acoplamento temporal desnecessário.',olhe:'tokens vermelhos para o Extrato e “Falhas por dependência” subindo.',foco:['ext']},
 {titulo:'Contas renomeia uma coluna',cfg:{sharedDb:true,mudaSchema:true,contrato:false},
  texto:'O time de Contas muda o próprio modelo. O Extrato lia aquela tabela direto e quebra. A mudança “interna” não era interna: o schema virou contrato implícito.',olhe:'leituras quebradas no Extrato e o banco em alerta.',foco:['cta','dbc','ext']},
 {titulo:'Evento com contrato',cfg:{sharedDb:false,mudaSchema:true,contrato:true},
  texto:'Transferências publica TransferenciaEfetivada com schema próprio; Extrato mantém uma projeção. Contas muda o modelo e ninguém percebe. O custo: o extrato fica alguns instantes atrás.',olhe:'eventos violeta na fila e zero leituras quebradas.',foco:['bus','ext']},
 {titulo:'Nem todo acoplamento é ruim',cfg:{limFora:true,limFailOpen:false},
  texto:'Limites precisa responder antes do débito: esse acoplamento de runtime é exigido pelo negócio. Com ele fora, recusar é o comportamento correto. Desacoplar aqui seria aprovar sem checar.',olhe:'recusas violeta, nenhuma transferência sem checar limite.',foco:['lim']},
 {titulo:'Conway: a organização desenha o sistema',cfg:{porCamada:false,mudancas:4},
  texto:'Um time por capacidade (Transferências ponta a ponta) muda e implanta sozinho. Com contrato e banco por serviço, cada mudança vira 1 time e 1 deploy.',olhe:'“Por mudança” caindo para 1 time · 1 deploy.',foco:['times','trf']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Acoplamento','<p>Grau em que uma mudança, falha ou escala em A obriga mudança, falha ou escala em B. Não é binário: mede-se pelo que propaga.</p>'],
  ['Coesão','<p>Quanto os elementos de um módulo pertencem ao mesmo propósito. Alta coesão = regras e dados de uma capacidade juntos; baixa = “serviço de utilidades”.</p>'],
  ['Temporal','<p>A e B precisam estar disponíveis ao mesmo tempo. Chamada síncrona cria; fila/evento remove (com custo de consistência eventual).</p>'],
  ['Runtime','<p>A precisa da resposta de B para continuar. Às vezes é obrigatório (limite antes do débito). A pergunta é: o negócio exige a resposta agora?</p>'],
  ['Deploy','<p>A e B precisam subir juntos para não quebrar. Sintoma: “release train”, feature flags cruzadas, versão travada.</p>'],
  ['Dados','<p>A lê ou escreve tabelas de B. O schema vira contrato implícito sem versão. Banco por serviço + API/evento torna o contrato explícito.</p>'],
  ['Organizacional','<p>Mudança exige vários times coordenando. A Lei de Conway (Melvin Conway, 1968) observa que sistemas espelham a estrutura de comunicação de quem os constrói.</p>'],
  ['Bounded context (DDD)','<p>Fronteira onde um modelo tem significado único (Eric Evans, 2003). Serviços costumam alinhar com contextos, mas um contexto pode ter vários serviços e um monólito modular pode ter vários contextos.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Monólito modular','Um time ou poucos times, domínio ainda mudando, mesma necessidade de escala','Partes com escala, ciclo de deploy ou requisitos de isolamento muito diferentes','Deploy único e transação local; disciplina de módulos é manual (precisa de testes de arquitetura)'],
   ['Microsserviços com contexto e dados próprios','Times independentes por capacidade, necessidade de deploy e escala separados','Fronteiras ainda incertas; time pequeno sem plataforma de observabilidade e deploy','Autonomia; paga rede, consistência eventual, operação e testes de contrato'],
   ['Banco compartilhado entre serviços','Transição curta, com dono único do schema e leituras somente por views versionadas','Vários times evoluindo o mesmo schema','Simplicidade inicial; schema vira contrato implícito e trava deploys'],
   ['Evento com contrato versionado','Consumidores toleram atraso e precisam reagir a fatos','O consumidor precisa da resposta antes de continuar','Remove acoplamento temporal; paga eventual, schema registry e deduplicação'],
   ['Chamada síncrona','A decisão depende da resposta (limite, saldo)','O efeito é secundário (extrato, notificação, analytics)','Simples e consistente; soma latência e multiplica indisponibilidade']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Monólito distribuído','<p>Serviços que só sobem juntos, falham juntos e mudam juntos. Paga latência de rede, falhas parciais e operação de N deploys sem ganhar independência. Sinais: deploy coordenado, banco compartilhado, cadeia síncrona longa, PR em 3 repositórios por feature.</p>'],
   ['Evento que vaza o modelo','<p>Publicar a entidade JPA como evento parece desacoplado, mas qualquer refatoração interna quebra consumidores. Mitigação: DTO de evento próprio, versionamento compatível, testes de contrato.</p>'],
   ['Desacoplar o que não pode','<p>Transformar a checagem de limite em assíncrona “para desacoplar” cria risco: dinheiro sai antes da decisão. Acoplamento necessário fica, com timeout, política de falha e SLO.</p>'],
   ['Custo de separar cedo','<p>Fronteira errada entre serviços é cara de mover (dados migrados, contratos públicos). No monólito modular, mover um módulo é refatoração.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Banco Aurora: 3 times, Transferências muda toda semana, Extrato tem pico de leitura 20× maior. Classifique.',itens:[
   ['Extrato lendo a tabela de Contas direto','Inadequada','Acoplamento de dados: mudança em Contas quebra Extrato.'],
   ['Extrato com projeção própria alimentada por evento','Adequada','Escala de leitura independente; tolera atraso de segundos.'],
   ['Checagem de limite por evento assíncrono','Inadequada','O débito depende da resposta; seria aprovar sem checar.'],
   ['Separar tudo em 12 microsserviços agora','Inadequada','3 times não sustentam 12 deploys; fronteiras ainda instáveis.'],
   ['Monólito modular com Extrato separado','Adequada','Separa só o que tem motivo medido (escala de leitura).']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',titulo:'Problem Statement, Requirements e Constraints',itens:[
   ['Problem Statement','<p>O Banco Aurora (fictício) dividiu o core em 4 serviços, mas cada incidente em um derruba os outros e toda feature exige release conjunto. Objetivo: redesenhar fronteiras para que mudanças e falhas fiquem contidas.</p>'],
   ['Requisitos funcionais','<ul><li>Transferir com checagem de limite.</li><li>Extrato com todas as transferências.</li><li>Contas mantém cadastro e saldo.</li></ul>'],
   ['Requisitos não funcionais','<ul><li>Extrato fora não pode impedir transferências.</li><li>Nenhuma transferência sem checar limite.</li><li>Mudança interna de um serviço não quebra outro.</li><li>Uma feature típica: 1 time, 1 deploy.</li><li>Extrato atualizado em até 5 s (eventual).</li></ul>'],
   ['Restrições','<ul><li>3 times; plataforma de deploy compartilhada.</li><li>Banco PostgreSQL único hoje (migração gradual).</li><li>Sem big-bang: strangler por etapas.</li></ul>']]},
  {tipo:'tabela',titulo:'Capacity Estimation (disponibilidade e latência compostas, premissas hipotéticas)',head:['Item','Premissa','Conta','Resultado'],rows:[
   ['Disponibilidade de cada serviço','99,9%/mês (hipótese)','—','43 min fora/mês cada'],
   ['Cadeia síncrona de 3','independentes, em série','0,999³','≈ 99,7% → ~2,2 h fora/mês'],
   ['Cadeia síncrona de 2','Extrato via evento','0,999²','≈ 99,8% → ~1,4 h fora/mês'],
   ['Latência da cadeia','30 ms por hop + 10 ms rede (hipótese)','3 × 40','≈ 120 ms só em chamadas'],
   ['Coordenação por feature','3 times × 2 h de alinhamento (hipótese)','3 × 2 h × 20 features/mês','≈ 120 h/mês de coordenação']],
   nota:'Disponibilidades em série multiplicam (supondo falhas independentes). Fila não aumenta a disponibilidade do consumidor; remove-o do caminho crítico.'},
  {tipo:'acordeao',titulo:'Architecture, Communication e Data Strategy',itens:[
   ['Architecture','<p>Contextos: Transferências (orquestra a operação), Limites, Contas (dono do saldo), Extrato (leitura). Monólito modular para Transferências+Limites é aceitável; Extrato separado pela escala de leitura.</p>'],
   ['Communication','<p>Síncrono: Transferências → Limites, Transferências → Contas (débito). Assíncrono: TransferenciaEfetivada → Extrato, Notificação. Contrato versionado em ambos.</p>'],
   ['Data Strategy','<p>Cada serviço é dono do próprio schema. Extrato mantém projeção desnormalizada. Migração: views versionadas como ponte → evento + projeção → remover acesso direto.</p>']]},
  {tipo:'tabela',titulo:'Failure Analysis',head:['Falha','Antes','Depois'],rows:[
   ['Extrato fora','Transferências abortam','Eventos acumulam; extrato atualiza ao voltar'],
   ['Contas muda schema','Extrato quebra','Nenhum impacto: contrato estável'],
   ['Limites fora','Varia por código','Recusa explícita (fail-closed), alarme'],
   ['Evento duplicado','—','Projeção idempotente por id do evento']]},
  {tipo:'acordeao',titulo:'Scalability, Security, Trade-off Matrix e Decision Record',itens:[
   ['Scalability','<p>Extrato escala leitura sozinho (réplicas/cache próprios). Transferências escala pela escrita. Separar permite dimensionar cada um pelo seu perfil.</p>'],
   ['Security','<p>Banco por serviço reduz o raio de vazamento: credencial do Extrato não lê dados de cadastro. Eventos sem dado pessoal desnecessário.</p>'],
   ['Trade-off Matrix','<table><tr><th>Decisão</th><th>Ganha</th><th>Paga</th></tr><tr><td>Extrato por evento</td><td>isolamento de falha</td><td>atraso de segundos</td></tr><tr><td>Banco por serviço</td><td>evolução independente</td><td>projeções, sem JOIN entre contextos</td></tr><tr><td>Contrato versionado</td><td>refatoração livre</td><td>schema e testes de contrato</td></tr><tr><td>Times por capacidade</td><td>1 time por feature</td><td>reorganização, plataforma comum</td></tr></table>'],
   ['Decision Record (ADR-002)','<p><b>Contexto:</b> 4 serviços acoplados por cadeia síncrona e banco compartilhado. <b>Decisão:</b> Extrato via evento com contrato versionado; banco por serviço por etapas; Limites segue síncrono com fail-closed. <b>Consequências:</b> eventual no extrato, operação de mensageria. <b>Revisar:</b> se o extrato precisar refletir em < 1 s.</p>']]}]},
 {tipo:'tabela',titulo:'Monólito modular × microsserviços',head:['Aspecto','Monólito modular','Microsserviços'],rows:[
  ['Deploy','Um artefato','Um por serviço'],
  ['Transação','Local, ACID entre módulos','Local por serviço; entre serviços, saga/eventual'],
  ['Falha','Processo inteiro','Parcial (precisa de timeouts e políticas)'],
  ['Fronteira','Pacotes/módulos (fácil mover)','Rede e contrato público (caro mover)'],
  ['Escala','Tudo junto','Por serviço'],
  ['Pré-requisitos','Testes de arquitetura (ArchUnit, Spring Modulith)','Observabilidade, CI/CD, contratos, plataforma']]}],

passosCfg:{},
passos:[
 {titulo:'Diagnóstico de monólito distribuído',intro:'Cinco perguntas, uma por tipo de acoplamento. O palco destaca onde cada sintoma aparece.',passos:fl([
  ['Temporal','Se o serviço B cair, A para? Se sim e o negócio não exige a resposta, há acoplamento temporal desnecessário.',['trf','ext'],['trf','ext'],'fail'],
  ['Runtime','A precisa da resposta de B para decidir? Limite antes do débito: sim. Extrato: não.',['lim'],['trf','lim']],
  ['Dados','Algum serviço lê tabela de outro? O schema virou contrato sem versão.',['dbc','ext'],['ext','dbc'],'fail'],
  ['Deploy','Uma feature exige subir mais de um serviço na mesma janela?',['times','trf'],['times','trf'],'mid'],
  ['Organizacional','Quantos times precisam concordar para uma mudança comum?',['times']]])},
 {titulo:'Estrangular o acoplamento (strangler)',passos:fl([
  ['1. Contrato do evento','Defina TransferenciaEfetivada com schema próprio (não a entidade).',['trf','bus'],['trf','bus'],'ok','public record TransferenciaEfetivadaV1(\n  String eventoId, String transferenciaId,\n  String contaOrigem, String contaDestino,\n  BigDecimal valor, Instant efetivadaEm) {}\n// não é a @Entity de Contas'],
  ['2. Publicar via outbox','Grava o evento na mesma transação do débito.',['trf'],['trf','bus'],'mid'],
  ['3. Projeção no Extrato','Extrato consome e grava a própria tabela; idempotente por eventoId.',['ext'],['bus','ext'],'ok','@KafkaListener(topics = "transferencias.v1")\nvoid on(TransferenciaEfetivadaV1 e) {\n  if (projecao.existsByEventoId(e.eventoId())) return;\n  projecao.save(LinhaExtrato.de(e));\n}'],
  ['4. Cortar a leitura direta','Revogue o grant do Extrato no schema de Contas.',['dbc'],null],
  ['5. Remover a chamada síncrona','Transferências deixa de chamar Extrato.',['trf']],
  ['6. Medir','Falhas por dependência, deploys por feature, lag da projeção.',['times']]])},
 {titulo:'Contrato de API × contrato de evento',passos:[
  {t:'API (pergunta)',d:'“Qual o limite disponível?” O chamador precisa da resposta agora; o provedor define o contrato e versiona (/v1, /v2 ou campos opcionais).',estado:['chamada sem versão','OpenAPI versionado']},
  {t:'Evento (fato)',d:'“TransferenciaEfetivada aconteceu.” O produtor não sabe quem consome; compatibilidade para trás e para frente importa mais.',estado:['entidade serializada','schema de evento com registro']},
  {t:'Mudança compatível',d:'Adicionar campo opcional: compatível. Renomear ou mudar tipo: quebra; publique v2 em paralelo e migre consumidores.',estado:['big-bang','expand → migrate → contract']}]}],

cenarios:[
 Q('Extrato cai com a atualização síncrona. O que acontece com as transferências?',['Seguem normalmente','Abortam: o Extrato está no caminho crítico','Ficam pendentes na fila','Duplicam'],1,
  'Acoplamento temporal: a transferência depende de algo que o negócio não exige na hora.',
  {titulo:'Cadeia síncrona',situacao:'Extrato fora; Transferências chama Extrato antes de responder.',skill:'temporal',setup:{cadeiaSync:true,extFora:true},rotulo:'cadeia síncrona',
   ate:P=>(P.c.falExt||0)>=3,tempo:10,resultado:P=>`${P.c.falExt||0} abortada(s), ${P.c.ok||0} ok.`,
   erros:['Colocar retry na chamada: aumenta latência e não resolve a queda.','Achar que circuit breaker resolve: ele falha rápido, mas a transferência continua falhando.']}),
 Q('Mesmo cenário, mas Extrato por evento. E agora?',['Transferências seguem; eventos esperam','Tudo para','Eventos se perdem','Extrato fica inconsistente para sempre'],0,
  'O evento desacopla a disponibilidade. Quando o Extrato volta, consome o atraso.',
  {titulo:'Por evento',situacao:'Extrato fora; atualização por evento.',skill:'temporal',antes:{cadeiaSync:true,extFora:true},setup:{cadeiaSync:false,extFora:true},rotulo:'por evento',
   ate:P=>(P.s.pend||0)>=4,tempo:10,resultado:P=>`${P.c.ok||0} ok; ${P.s.pend||0} evento(s) esperando.`,
   erros:['Esquecer que o extrato fica atrasado: o requisito precisa aceitar isso.']}),
 Q('Contas renomeia uma coluna e o Extrato lê o banco compartilhado. Resultado?',['Nada','Extrato quebra ao ler','Contas falha','O banco migra sozinho'],1,
  'O schema era contrato implícito. Mudança interna virou mudança pública.',
  {titulo:'Schema como contrato',situacao:'Banco compartilhado; Contas muda o modelo.',skill:'dados',setup:{sharedDb:true,mudaSchema:true},rotulo:'banco compartilhado',
   ate:P=>(P.c.quebra||0)>=3,tempo:10,resultado:P=>`${P.c.quebra||0} leitura(s) quebradas.`,
   erros:['Resolver com “avisar no Slack antes de mudar”: vira acoplamento organizacional.']}),
 Q('Banco por serviço, mas o evento é a entidade interna serializada. Contas muda o modelo. E aí?',['Nada quebra: há banco separado','Consumidores do evento quebram','Só o banco quebra','Contas não compila'],1,
  'Banco separado não basta: o contrato publicado vazou o modelo interno.',
  {titulo:'Evento que vaza',situacao:'Banco por serviço, evento = entidade.',skill:'contrato',setup:{contrato:false,mudaSchema:true},rotulo:'entidade no evento',
   ate:P=>(P.c.quebra||0)>=3,tempo:12,resultado:P=>`${P.c.quebra||0} leitura(s) quebradas no Extrato.`,
   erros:['Achar que “ser evento” desacopla por definição.','Versionar só a API REST e esquecer os eventos.']}),
 Q('Limites caiu e a política é aprovar sem checar. O palco mostra…',['Transferências sem checagem de limite','Recusas','Nada','Fila de limites'],0,
  'Desacoplar uma dependência necessária troca falha visível por risco de negócio.',
  {titulo:'Limites fail-open',situacao:'Limites fora; política aprova.',skill:'necessaria',setup:{limFora:true,limFailOpen:true},rotulo:'aprova sem checar',
   ate:P=>(P.c.sem||0)>=3,tempo:10,resultado:P=>`${P.c.sem||0} sem checar limite.`,
   erros:['Chamar isso de resiliência: é aceitar risco sem dono.']}),
 Q('Times por camada técnica. Quantos times uma mudança comum envolve?',['1','3','0','Depende do Kafka'],1,
  'Conway: estrutura por camada gera mudanças que atravessam times.',
  {titulo:'Conway',situacao:'Front, back e DBA separados.',skill:'conway',setup:{porCamada:true,mudancas:5},rotulo:'por camada',
   ate:P=>(P.c.mud||0)>=2,tempo:8,resultado:P=>`Por mudança: ${P.s.ultTimes} times, ${P.s.ultDeploys} deploys.`,
   erros:['Reorganizar times sem mudar fronteiras de código e dados.']}),
 Q('O preset “monólito distribuído completo”: o que você corrige primeiro?',['Trocar o banco por NoSQL','A cadeia síncrona com o Extrato, pois derruba o negócio agora','Criar mais serviços','Nada, é normal'],1,
  'Primeiro o que causa indisponibilidade; depois dados e contratos; por fim organização.',
  {titulo:'Monólito distribuído',situacao:'Todas as formas de acoplamento ao mesmo tempo.',skill:'temporal',setup:{cadeiaSync:true,extFora:true,sharedDb:true,mudaSchema:true,contrato:false,porCamada:true,mudancas:4},rotulo:'tudo acoplado',
   ate:P=>(P.c.falExt||0)>=3,tempo:10,resultado:P=>`${P.c.falExt||0} abortadas; ${P.s.ultTimes||0} times por mudança.`,
   erros:['Reescrever tudo de uma vez: strangler por etapas reduz risco.']})],

skills:[
 {id:'temporal',nome:'Acoplamento temporal',curto:'Temporal',
  main:Q('Extrato está no caminho síncrono e cai. Qual mudança preserva as transferências?',['Retry agressivo','Atualizar o Extrato por evento','Escalar o Extrato','Timeout maior'],1,'Tira o Extrato do caminho crítico.',
   {setup:{cadeiaSync:true,extFora:true},rotulo:'Extrato fora',ate:P=>(P.c.falExt||0)>=2,tempo:8,resultado:P=>`${P.c.falExt||0} abortadas.`}),
  nar:Q('Acoplamento temporal significa…',['Mesma linguagem','Os dois precisam estar no ar ao mesmo tempo','Mesmo banco'],1,'Dependência de disponibilidade simultânea.'),
  devil:Q('Com circuit breaker, a cadeia síncrona fica desacoplada?',['Sim','Não: ele falha rápido, mas a transferência ainda depende do Extrato','Sim, se for Resilience4j'],1,'Circuit breaker protege recursos; não remove a dependência.'),
  explica:'Acoplamento <b>temporal</b> exige disponibilidade simultânea. Se o negócio não precisa da resposta na hora, publique um <b>evento</b> e deixe o consumidor processar quando puder. Custo: <b>consistência eventual</b> e operar a fila.',
  reteste:Q('Notificação de push no caminho síncrono é exemplo de…',['Acoplamento necessário','Acoplamento temporal desnecessário','Coesão'],1,'O push tolera atraso.'),
  tarefa:{texto:'Com o Extrato <b>fora do ar</b>, conclua <b>8 transferências</b> sem nenhuma abortada por causa dele.',setup:{cadeiaSync:true,extFora:true},restricao:c=>c.extFora,check:P=>(P.c.ok||0)>=8&&!P.c.falExt,
   dica:'O dinheiro precisa esperar o extrato? Reinicie o palco depois de mudar.',ok:'O Extrato saiu do caminho crítico; os eventos esperam por ele.'}},
 {id:'necessaria',nome:'Dependência de runtime necessária',curto:'Necessária',
  main:Q('Limites fora. O que preserva o requisito “nenhuma sem checar limite”?',['Aprovar e checar depois','Recusar enquanto Limites estiver fora','Passar Limites para evento'],1,'Dependência exigida pelo negócio fica síncrona, com política de falha.',
   {setup:{limFora:true,limFailOpen:true},rotulo:'aprova sem checar',ate:P=>(P.c.sem||0)>=2,tempo:8,resultado:P=>`${P.c.sem||0} sem checar.`}),
  nar:Q('Quando uma chamada síncrona é legítima?',['Nunca','Quando a decisão depende da resposta','Sempre'],1,'Pergunta antes de agir.'),
  devil:Q('Para desacoplar tudo, Limites deveria virar evento. Concorda?',['Sim','Não: o débito precisa da resposta antes; evento seria aprovar sem decidir','Sim, com Kafka'],1,'Desacoplar não é objetivo; é meio.'),
  explica:'Acoplamento de <b>runtime necessário</b> existe quando a decisão depende de outro contexto. Mantenha síncrono, com <b>timeout</b>, <b>política de falha</b> explícita e SLO do provedor. Alternativa quando o dado muda pouco: réplica local/cache com validade — e aceitar o risco do dado velho.',
  reteste:Q('Saldo disponível para debitar pode vir de uma projeção eventual?',['Sim, sempre','Não para decidir o débito; o dono do saldo decide','Só à noite'],1,'Decisão de dinheiro no dono do dado.'),
  tarefa:{texto:'Com Limites <b>fora</b>, garanta <b>zero transferências sem checar limite</b> e <b>4 recusas</b> registradas.',setup:{limFora:true,limFailOpen:true},restricao:c=>c.limFora,check:P=>!P.c.sem&&(P.c.recLim||0)>=4,
   dica:'O requisito vale mesmo durante o incidente. Reinicie o palco.',ok:'Dependência necessária com política explícita: falha visível, não risco oculto.'}},
 {id:'dados',nome:'Acoplamento de dados',curto:'Dados',
  main:Q('Extrato lê a tabela de Contas. Contas muda o modelo. Qual a correção estrutural?',['Avisar antes','Banco por serviço + projeção alimentada por evento','Trigger no banco'],1,'O dono do dado publica; os outros mantêm a própria cópia.',
   {setup:{sharedDb:true,mudaSchema:true},rotulo:'banco compartilhado',ate:P=>(P.c.quebra||0)>=2,tempo:10,resultado:P=>`${P.c.quebra||0} quebradas.`}),
  nar:Q('Num banco compartilhado, o schema de Contas é…',['Privado de Contas','Contrato implícito com todos que leem','Irrelevante'],1,'Sem versão e sem dono claro.'),
  devil:Q('Banco por serviço significa um servidor físico por serviço?',['Sim','Não: pode ser schema/usuário separado no mesmo servidor, desde que só o dono acesse','Sim, por segurança'],1,'O que importa é a posse do schema.'),
  explica:'Compartilhar tabelas torna o schema um <b>contrato implícito</b>. Dê a cada serviço a <b>posse</b> dos seus dados; outros consomem via API ou evento e mantêm <b>projeções</b>. Custo: sem JOIN entre contextos, dados duplicados e eventual.',
  reteste:Q('Uma view versionada para leitura do Extrato é…',['Proibida','Ponte aceitável numa migração, com dono e versão','A solução final obrigatória'],1,'Transição, não destino obrigatório.'),
  tarefa:{texto:'Contas <b>vai mudar o modelo</b>. Faça o Extrato processar <b>6 atualizações</b> sem <b>nenhuma leitura quebrada</b>.',setup:{sharedDb:true,mudaSchema:true},restricao:c=>c.mudaSchema,check:P=>(P.s.extOk||0)>=6&&!P.c.quebra,
   dica:'Quem deveria poder ler a tabela de Contas? Reinicie o palco.',ok:'Cada um dono dos próprios dados; mudança interna ficou interna.'}},
 {id:'contrato',nome:'Contrato de API e de evento',curto:'Contrato',
  main:Q('Banco por serviço, mas o evento é a entidade interna. O que fazer?',['Voltar ao banco compartilhado','Publicar um schema de evento próprio e versionado','Parar de usar eventos'],1,'O contrato é o que você publica, não o que você guarda.',
   {setup:{contrato:false,mudaSchema:true},rotulo:'entidade no evento',ate:P=>(P.c.quebra||0)>=2,tempo:12,resultado:P=>`${P.c.quebra||0} quebradas.`}),
  nar:Q('Adicionar um campo opcional ao evento é…',['Mudança que quebra','Compatível','Proibido'],1,'Consumidores tolerantes ignoram o campo.'),
  devil:Q('Se publicarmos evento, estamos desacoplados por definição?',['Sim','Não: o formato do evento é contrato e pode acoplar tanto quanto uma tabela','Sim, se for assíncrono'],1,'Assíncrono remove acoplamento temporal, não o de contrato.'),
  explica:'API e evento são <b>contratos públicos</b>: defina schema próprio, evolua de forma compatível (expand → migrate → contract), use testes de contrato e, quando aplicável, schema registry. Nunca serialize a entidade de persistência.',
  reteste:Q('Renomear um campo do evento exige…',['Nada','Nova versão em paralelo e migração dos consumidores','Só avisar'],1,'Mudança incompatível.'),
  tarefa:{texto:'Com <b>banco por serviço e evento</b> e Contas <b>mudando o modelo</b>, processe <b>6 atualizações</b> sem quebra.',setup:{contrato:false,mudaSchema:true},restricao:c=>c.mudaSchema&&!c.sharedDb&&!c.cadeiaSync,check:P=>(P.s.extOk||0)>=6&&!P.c.quebra,
   dica:'O problema não está no banco nem no transporte. Reinicie o palco.',ok:'Contrato próprio isolou a refatoração interna.'}},
 {id:'conway',nome:'Deploy, organização e Conway',curto:'Conway',
  main:Q('Cada mudança exige 3 times e 3 deploys. O que reduz para 1 e 1?',['Mais reuniões','Times por capacidade + banco próprio + contrato versionado','Release train mensal'],1,'Fronteira de time, código e dados alinhadas.',
   {setup:{porCamada:true,sharedDb:true,contrato:false,mudancas:5},rotulo:'3 × 3',ate:P=>(P.c.mud||0)>=2,tempo:8,resultado:P=>`${P.s.ultTimes} times, ${P.s.ultDeploys} deploys.`}),
  nar:Q('A Lei de Conway diz que…',['Sistemas espelham a estrutura de comunicação da organização','Todo sistema deve ser microsserviço','Times grandes são melhores'],0,'Melvin Conway, 1968.'),
  devil:Q('Basta reorganizar os times para resolver?',['Sim','Não: se o banco e os contratos continuam compartilhados, o deploy continua acoplado','Sim, com OKRs'],1,'Organização e arquitetura precisam mudar juntas (“manobra inversa de Conway”).'),
  explica:'<b>Acoplamento de deploy</b> e <b>organizacional</b> andam juntos. Alinhe <b>time ↔ capacidade ↔ dados ↔ contrato</b>: um time dono de um contexto, com schema próprio e contratos versionados, muda e implanta sozinho.',
  reteste:Q('Feature que exige PR em 3 repositórios com merge sincronizado indica…',['Boa modularidade','Acoplamento de deploy','Coesão alta'],1,'Mudança que deveria ser local está espalhada.'),
  tarefa:{texto:'Faça cada mudança de produto exigir <b>1 time e 1 deploy</b> (pelo menos 2 mudanças observadas).',setup:{porCamada:true,sharedDb:true,mudancas:5},check:P=>(P.c.mud||0)>=2&&P.s.ultTimes===1&&P.s.ultDeploys===1,
   dica:'Olhe o “Por mudança”: o número de times e o de deploys têm causas diferentes.',ok:'Organização, dados e contrato alinhados: mudança local, deploy local.'}}],

diagnostico:[
 Q('Serviço A só funciona se B estiver no ar. Isso é acoplamento…',['De dados','Temporal','Organizacional','Não sei'],1,'',{skill:'temporal'}),
 Q('Checar limite antes de debitar deve ser…',['Assíncrono','Síncrono com política de falha','Opcional','Não sei'],1,'',{skill:'necessaria'}),
 Q('Dois serviços lendo a mesma tabela compartilham…',['Só infraestrutura','Um contrato implícito (o schema)','Nada','Não sei'],1,'',{skill:'dados'}),
 Q('Publicar a entidade JPA como evento…',['Desacopla','Vaza o modelo interno','É obrigatório','Não sei'],1,'',{skill:'contrato'}),
 Q('A Lei de Conway relaciona arquitetura e…',['Hardware','Estrutura de comunicação dos times','Linguagem','Não sei'],1,'',{skill:'conway'})],

final:{pergunta:Q('Quatro serviços falham juntos, quebram juntos e sobem juntos. Como você chama isso?',['Microsserviços maduros','Monólito distribuído','Monólito modular','SOA clássica'],1,'Custos da distribuição sem a independência.',
  {setup:{cadeiaSync:true,extFora:true,sharedDb:true,mudaSchema:true,contrato:false,porCamada:true,mudancas:4},rotulo:'monólito distribuído',tempo:4}),
 tarefa:{texto:'Prova: o Banco Aurora tem um monólito distribuído. Com o <b>Extrato fora</b> e Contas <b>mudando o modelo</b>, chegue a <b>8 transferências</b> sem abortar por causa do Extrato, <b>eventos guardados</b> para ele (≥ 3), <b>nenhuma leitura quebrada</b> e mudanças de produto com <b>1 time e 1 deploy</b>. Reinicie o palco depois de ajustar.',
  setup:{cadeiaSync:true,extFora:true,sharedDb:true,mudaSchema:true,contrato:false,porCamada:true,mudancas:4},
  restricao:c=>c.extFora&&c.mudaSchema,
  check:P=>(P.c.ok||0)>=8&&!P.c.falExt&&!P.c.quebra&&(P.s.pend||0)>=3&&P.s.ultTimes===1&&P.s.ultDeploys===1&&!P.c.sem,
  dica:'Temporal, dados, contrato e organização: cada sintoma tem uma causa diferente.',ok:'Fronteiras reais: falhas contidas, mudanças locais, dependências necessárias explícitas.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'percurso',itens:[
  {nome:'1. Startup com 1 time',passos:[{fase:'Contexto',d:'8 devs, produto mudando toda semana.'},{fase:'Decisão',d:'Monólito modular com módulos por contexto e ArchUnit/Spring Modulith verificando dependências.'},{fase:'Trade-off',d:'Um deploy; escala junto.'}],fim:'Velocidade alta, fronteiras baratas de mover.',risco:'Módulos sem regra viram bola de lama.'},
  {nome:'2. Banco com 3 times e banco compartilhado',passos:[{fase:'Contexto',d:'Features exigem release conjunto; incidentes cruzados.'},{fase:'Decisão',d:'Strangler: evento versionado para Extrato, views como ponte, revogar grants.'},{fase:'Trade-off',d:'Meses de migração; eventual no extrato.'}],fim:'1 time · 1 deploy por feature na maioria dos casos.',risco:'Parar no meio, com banco e eventos ao mesmo tempo.'},
  {nome:'3. Grande organização com 40 serviços',passos:[{fase:'Contexto',d:'Cadeias síncronas de 6 hops, p99 alto.'},{fase:'Decisão',d:'Mapear contextos, fundir serviços excessivamente finos, eventos para leituras, plataforma de contratos.'},{fase:'Trade-off',d:'Menos serviços, mais módulos.'}],fim:'Menos hops, menos incidentes cruzados.',risco:'Tratar fusão como retrocesso: o objetivo é independência, não contagem.'}]}]},
 {tipo:'lista',titulo:'Fontes e leitura',itens:['Melvin Conway — “How Do Committees Invent?”, Datamation, 1968.','Eric Evans — Domain-Driven Design, 2003 (Bounded Context).','Sam Newman — Building Microservices, 2ª ed., 2021 (tipos de acoplamento, strangler).','Martin Fowler — “MonolithFirst”, 2015; “StranglerFigApplication”.','Matthew Skelton e Manuel Pais — Team Topologies, 2019.','Spring Modulith (projeto oficial Spring) — verificação de módulos em monólitos; confira a versão atual.']}],
mapa:[
 {tipo:'lista',titulo:'Onde este lab se encaixa',itens:['<b>Antes:</b> SD fundamentos (requisitos e trade-offs), Arquitetura Hexagonal.','<b>Este lab:</b> tipos de acoplamento, coesão, contexto, contratos, Conway.','<b>Próximo:</b> Comunicação síncrona e assíncrona (sd-sync-async).','<b>Relacionados:</b> DDD Tático, Design de APIs e Contratos, Sagas e Outbox, Mensageria Confiável.']},
 {tipo:'tabela',titulo:'Sintoma → acoplamento → correção',head:['Sintoma','Acoplamento','Correção típica'],rows:[['B cai, A para','Temporal','Evento/fila, se o negócio tolera atraso'],['Mudança de coluna quebra outro serviço','Dados','Banco por serviço + projeção'],['Refatoração quebra consumidor do evento','Contrato','Schema próprio versionado'],['Release conjunto','Deploy','Contratos compatíveis, posse de dados'],['3 times por feature','Organizacional','Times por capacidade']]}]
};
})();
