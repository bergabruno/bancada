/* Tema: Governança e IA responsável — inventário, risco, avaliação de impacto, dados pessoais, viés por grupo,
   transparência, humano no circuito, registro com versão, incidentes e fornecedores (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- simulação do palco ----------
 Uma empresa fictícia (Ipê Logística) usa um modelo de um fornecedor fictício para triar candidaturas a vagas.
 Candidaturas chegam em ciclo fixo de 10: grupos A e B alternados, 3 de 5 aptas em cada grupo (taxa real igual).
 O "modelo" é determinístico. Ele recomenda avançar toda candidatura apta, com três exceções que só atingem o grupo B:
  - lacuna no currículo (prompt v1 pesa lacuna; v2 não pesa)            → apta B de posição 0 reprovada
  - CEP enviado ao modelo (dados nível 0 ou 1; o CEP funciona como proxy) → apta B de posição 2 reprovada
  - nova versão do fornecedor em uso (alias "latest" + troca publicada)   → apta B de posição 1 reprovada
 Os mecanismos, os grupos e os números são ilustrativos. Nada aqui é dado real. */
const LIM=10; /* limite ilustrativo de diferença entre grupos, em pontos percentuais */
const CAMPOS=[4,1,0]; /* campos pessoais enviados ao fornecedor por candidatura, por nível de dados */
const testeDelta=c=>20*((c.dados<2?1:0)+(c.promptV2?0:1)); /* diferença no conjunto de teste da avaliação de impacto */
const aiaBarra=c=>c.classe===2&&testeDelta(c)>LIM;
const deriva=c=>c.troca&&!c.fixar;
const iaLigada=P=>!P.s.pausada&&!aiaBarra(P.cfg);
function taxas(P){const h=P.s.hist,r={A:[0,0],B:[0,0]};h.forEach(x=>{r[x.g][0]++;if(x.rec)r[x.g][1]++});return r}
function delta(P){const r=taxas(P);if(r.A[0]<10||r.B[0]<10)return null;return Math.round((r.A[1]/r.A[0]-r.B[1]/r.B[0])*100)}
const pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
const ult=(P,n)=>P.s.ult.slice(-n);

function recIA(c,g,j){
 if(j>=3)return {rec:false,mot:'requisito obrigatório ausente'};
 if(g==='A')return {rec:true,mot:'experiência compatível'};
 if(j===0&&!c.promptV2)return {rec:false,mot:'lacuna no currículo'};
 if(j===2&&c.dados<2)return {rec:false,mot:'CEP (proxy)'};
 if(j===1&&deriva(c))return {rec:false,mot:'nova versão do fornecedor'};
 return {rec:true,mot:'experiência compatível'}}

function novo(P){const s=P.s,c=P.cfg;const n=++s.n,k=(n-1)%10,g=k%2?'B':'A',j=Math.floor(k/2);
 const d={id:n,g,j,apto:j<3,via:'ia',rec:null,final:null,aviso:true,rast:false,ident:0,ret:false,mot:'',contest:false,rev:false,log:false};
 P.log('candidatura',{id:n,g});
 P.send('cand','dados','ok',()=>{
  if(!iaLigada(P)){d.via=s.pausada?'pausa':'aia';P.count('manuais');P.count('fila');
   return P.send('dados','decisao','mid',()=>P.send('decisao','humano','mid',()=>{d.final=d.apto;d.mot='decisão humana ('+(d.via==='pausa'?'IA desligada':'IA barrada pela avaliação')+')';
    if(P.cfg.registro){d.log=true;P.send('humano','auditoria','ok')}fim(P,d)}))}
  const cf=P.cfg;d.ident=CAMPOS[cf.dados];if(d.ident)P.count('ident',d.ident);
  P.send('dados','modelo',cf.dados<2?'mid':'ok',()=>P.send('modelo','forn','ok',()=>{
   if(!P.cfg.contrato){d.ret=true;P.count('retidos')}
   P.send('forn','modelo','ok',()=>{const cc=P.cfg;const r=recIA(cc,g,j);d.rec=r.rec;d.mot=r.mot;d.versao=deriva(cc)?'nova':'testada';d.fixo=cc.fixar;
    s.hist.push({g,rec:r.rec});while(s.hist.length>20)s.hist.shift();monitor(P);
    if(cc.registro){d.log=true;P.send('modelo','auditoria','ok')}
    P.send('modelo','decisao',r.rec?'ok':(d.apto?'fail':'mid'),()=>revisar(P,d))})}))})}

function revisar(P,d){const c=P.cfg;
 if(d.rec){d.final=true;return fim(P,d)}
 if(c.revisao===2){P.count('fila');P.count('revisoes');return P.send('decisao','humano','mid',()=>{d.final=d.apto;if(d.apto){d.rev=true;P.count('revertidos')}fim(P,d)})}
 if(c.revisao===1){P.count('fila');P.count('carimbos');return P.send('decisao','humano','mid',()=>{d.final=false;fim(P,d)})}
 d.final=false;fim(P,d)}

function fim(P,d){const c=P.cfg,s=P.s;
 if(d.via==='ia'){d.aviso=!!c.aviso;if(!d.aviso)P.count('semAviso')}
 if(d.via==='ia'&&d.apto&&!d.final&&c.aviso&&(s.cont++%2===0)){
  d.contest=true;P.count('contest');P.count('fila');
  return P.send('decisao','cand','ok',()=>P.send('cand','decisao','mid',()=>P.send('decisao','humano','mid',()=>{d.final=true;d.rev=true;fecha(P,d)})))}
 fecha(P,d)}

function fecha(P,d){const c=P.cfg,s=P.s;
 d.rast=d.log&&(d.via!=='ia'||d.fixo);if(d.rast)P.count('rast');
 d.indev=d.via==='ia'&&d.apto&&!d.final;
 if(d.indev){P.count('indev');if(d.log&&s.pausada&&c.registro){P.count('reparados');P.count('fila')}else if(d.log)s.indevLog++;else s.indevSemLog++;P.flash('cand','alert');P.log('apto-barrado',{id:d.id,g:d.g,motivo:d.mot})}
 P.count('fim');
 const kind=d.indev?'fail':(d.via!=='ia'||d.rev||!d.aviso)?'mid':'ok';
 P.win('dec',kind);s.ult.push(d);while(s.ult.length>40)s.ult.shift();
 if(d.log){s.audit.push(`{"cand":"C-${String(d.id).padStart(3,'0')}","via":"${d.via==='ia'?'ia':'humano'}"`+(d.via==='ia'?`,"modelo":"${d.fixo?'triagem-2026-09':'triagem-latest'}","prompt":"${c.promptV2?'v2':'v1'}","recomendou":"${d.rec?'avancar':'reprovar'}","motivo":"${d.mot}"`:'')+`,"final":"${d.final?'avancou':'reprovado'}"${d.rev?',"revisado":true':''}}`);while(s.audit.length>6)s.audit.shift()}
 s.ultima={id:d.id,g:d.g,apto:d.apto,via:d.via,rec:d.rec,final:d.final,mot:d.mot,aviso:d.aviso,contest:d.contest,rev:d.rev};
 if(d.via==='ia'||d.final)P.send('decisao','cand',d.indev?'fail':(d.via==='ia'&&!d.aviso)?'blocked':'ok')}

function monitor(P){const c=P.cfg,s=P.s;const dl=delta(P);s.delta=dl;if(dl===null)return;
 if(c.classe!==2){s.alerta=false;return}
 const al=dl>LIM;if(al&&!s.alerta){P.count('alertas');P.log('alerta-vies',{delta:dl});P.send('decisao','vies','fail',()=>P.send('vies','incid','fail'))}
 s.alerta=al}

function pausar(P){const s=P.s;s.pausada=true;P.count('pausas');P.log('ia-desligada',{t:+P.t.toFixed(1)});P.flash('modelo','alert');
 P.send('incid','humano','mid');
 if(P.cfg.registro&&s.indevLog){const n=s.indevLog;s.indevLog=0;P.count('reparados',n);P.count('fila',n);P.log('afetados-reavaliados',{n});P.send('incid','auditoria','mid')}}

const palco={
 nodes:[
  {id:'cand',label:'Candidatos',x:.1,y:.16},{id:'dados',label:'Coleta',x:.36,y:.16},{id:'modelo',label:'Modelo IA',x:.62,y:.16},{id:'forn',label:'Fornecedor',x:.88,y:.16},
  {id:'decisao',label:'Decisão',x:.36,y:.5},{id:'humano',label:'Revisor',x:.62,y:.5},{id:'auditoria',label:'Auditoria',x:.88,y:.5},
  {id:'inv',label:'Inventário',x:.1,y:.84},{id:'vies',label:'Monitor',x:.36,y:.84},{id:'incid',label:'Incidente',x:.62,y:.84}],
 edges:[{from:'cand',to:'dados'},{from:'dados',to:'modelo'},{from:'modelo',to:'forn',dash:true},
  {from:'dados',to:'decisao',dash:true},{from:'modelo',to:'decisao'},{from:'decisao',to:'cand'},
  {from:'decisao',to:'humano'},{from:'humano',to:'auditoria',show:c=>c.registro},{from:'modelo',to:'auditoria',show:c=>c.registro},
  {from:'inv',to:'vies',dash:true,show:c=>c.classe===2},{from:'decisao',to:'vies',show:c=>c.classe===2},{from:'vies',to:'incid',show:c=>c.classe===2},
  {from:'incid',to:'humano',show:c=>c.plano},{from:'incid',to:'auditoria',dash:true,show:c=>c.plano&&c.registro}],
 defaults:{classe:2,dados:2,promptV2:true,fixar:true,troca:false,revisao:2,aviso:true,registro:true,plano:true,contrato:true},
 controls:[
  {type:'range',key:'classe',label:'Inventário',min:0,max:2,fmt:v=>['fora do inventário','inventariado: risco baixo','inventariado: alto risco'][v]},
  {type:'range',key:'dados',label:'Dados enviados ao modelo',min:0,max:2,fmt:v=>['nome, CPF, nascimento, CEP','pseudônimo + CEP','só competências e experiência'][v]},
  {type:'toggle',key:'promptV2',label:'Prompt de triagem',onTxt:'v2 (lacuna não pesa)',offTxt:'v1 (pesa lacuna)'},
  {type:'toggle',key:'fixar',label:'Versão do modelo',onTxt:'fixada',offTxt:'alias latest'},
  {type:'toggle',key:'troca',label:'Fornecedor publica nova versão'},
  {type:'range',key:'revisao',label:'Revisão humana das reprovações',min:0,max:2,fmt:v=>['nenhuma','carimbo em lote','revisor com evidência'][v]},
  {type:'toggle',key:'aviso',label:'Aviso ao candidato (IA + motivo + revisão)'},
  {type:'toggle',key:'registro',label:'Registro de auditoria'},
  {type:'toggle',key:'plano',label:'Plano de incidente com desligamento'},
  {type:'toggle',key:'contrato',label:'Contrato com fornecedor',onTxt:'sem retenção nem treino',offTxt:'termos padrão'}],
 presets:[
  {label:'Governança completa',cfg:{}},
  {label:'IA sombra',cfg:{classe:0,dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false}},
  {label:'Classificada como baixo risco',cfg:{classe:1,dados:1,promptV2:false,revisao:0,plano:false}},
  {label:'Fornecedor troca o modelo',cfg:{troca:true,fixar:false,revisao:0}},
  {label:'Troca sem registro',cfg:{troca:true,fixar:false,revisao:0,registro:false}},
  {label:'Revisão carimbo',cfg:{troca:true,fixar:false,revisao:1,plano:false}}],
 counters:[
  {key:'fim',label:'Decididos'},
  {key:'indev',label:'Aptos barrados',tone:'fail'},
  {key:'deltaC',label:'Δ A−B (IA)',tone:'mid',get:P=>{const d=P.s.delta;return d===null||d===undefined?'—':d+' p.p.'},dep:['fim']},
  {key:'rastC',label:'Rastreáveis',get:P=>pct(P.c.rast||0,P.c.fim||0),dep:['fim','rast']},
  {key:'ident',label:'Campos pessoais',tone:'fail'},
  {key:'fila',label:'Fila humana',tone:'mid'}],
 windows:[{key:'dec',label:'Últimas decisões',size:12}],
 legend:[['ok','decisão da IA, correta e informada'],['mid','manual, revisada, contestada ou sem aviso'],['fail','candidato apto barrado'],['mute','resposta sem aviso de IA']],
 configNome:'inventario-ia/triagem-curriculos.yml (simulação)',
 init(){return {n:0,cont:0,hist:[],ult:[],audit:[],delta:null,alerta:false,pausada:false,indevLog:0,indevSemLog:0,ultima:null}},
 tick(P){const s=P.s,c=P.cfg;P.every('novo',1,()=>novo(P));
  if(s.alerta&&c.plano&&c.classe===2&&!s.pausada)pausar(P)},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cand',{st:(P.c.indev||0)&&s.ultima&&s.ultima.final===false&&s.ultima.apto?'alert':c.aviso?'on':'mid',sub:c.aviso?'com aviso':'sem aviso'});
  P.node('dados',{st:c.dados===2?'on':c.dados===1?'mid':'alert',sub:['CPF e CEP','pseudo + CEP','competências'][c.dados]});
  P.node('modelo',{st:s.pausada?'off':aiaBarra(c)?'off':deriva(c)?'mid':'on',sub:s.pausada?'desligado':aiaBarra(c)?'barrado (AIA)':(c.promptV2?'p.v2':'p.v1')+' · '+(c.fixar?'fixo':(c.troca?'nova':'latest'))});
  P.node('forn',{st:c.contrato?'on':'mid',sub:c.contrato?'sem retenção':'retém dados'});
  P.node('decisao',{st:iaLigada(P)?'on':'mid',sub:iaLigada(P)?'via IA':'manual'});
  P.node('humano',{st:s.pausada||aiaBarra(c)?'mid':c.revisao===2?'on':c.revisao===1?'mid':'off',sub:s.pausada||aiaBarra(c)?'decide tudo':['ausente','carimbo','c/ evidência'][c.revisao]});
  P.node('auditoria',{st:!c.registro?'off':c.fixar?'on':'mid',sub:!c.registro?'desligada':c.fixar?'versão exata':'sem versão'});
  P.node('inv',{st:c.classe===2?'on':c.classe===1?'mid':'alert',sub:['fora','risco baixo','alto risco'][c.classe]});
  P.node('vies',{st:c.classe!==2?'off':s.alerta?'alert':'on',sub:c.classe!==2?'sem dono':s.delta===null?'medindo':'Δ '+s.delta+' p.p.'});
  P.node('incid',{st:s.pausada?'alert':c.classe===2&&s.alerta&&!c.plano?'alert':c.plano?'on':'off',sub:s.pausada?'IA desligada':c.plano?'plano pronto':s.alerta&&c.classe===2?'sem resposta':'sem plano'})},
 configText(c){return [
  '# inventário de usos de IA · Ipê Logística (fictício)',
  'uso: triagem-curriculos',
  'dono: time de Pessoas + engenharia de plataforma',
  'classe_de_risco: '+['nao_inventariado   # ninguém responde por ele','baixo   # sem avaliação de impacto nem monitor por grupo','alto   # afeta acesso a emprego: exige avaliação, monitor e plano'][c.classe],
  'avaliacao_de_impacto: '+(c.classe===2?(aiaBarra(c)?'reprovada   # Δ no teste = '+testeDelta(c)+' p.p. > '+LIM+': IA não entra em produção':'aprovada   # Δ no teste = '+testeDelta(c)+' p.p.'):'nao_feita'),
  'dados_ao_modelo: '+['[nome, cpf, data_nascimento, cep, curriculo]','[pseudonimo, cep, curriculo]','[competencias, experiencia]   # sem identificação'][c.dados],
  'modelo: '+(c.fixar?'fornecedor-x/triagem-2026-09   # versão fixada':'fornecedor-x/triagem-latest   # alias: muda quando o fornecedor publica')+(c.troca?'\n# fornecedor publicou triagem-2026-11'+(c.fixar?' (avaliar antes de migrar)':' (já em uso, sem teste)'):''),
  'prompt: triagem-'+(c.promptV2?'v2   # instrui a ignorar lacunas no currículo':'v1   # “prefira trajetória contínua”'),
  'revisao_humana: '+['nenhuma   # a IA reprova sozinha','carimbo   # lote aprovado sem abrir o currículo','reprovacoes_com_evidencia   # revisor vê currículo e motivo'][c.revisao],
  'aviso_ao_candidato: '+(c.aviso?'{ usa_ia: true, motivo_principal: true, pedir_revisao: true }':'nenhum'),
  'auditoria: '+(c.registro?'{ campos: [candidatura, via, modelo, prompt, recomendacao, motivo, revisor, final], retencao: prazo_definido }':'desligada'),
  'monitor_por_grupo: '+(c.classe===2?'{ janela: 20, minimo_por_grupo: 10, limite_diferenca: '+LIM+'pp }':'nenhum'),
  'incidente: '+(c.plano?'{ ao_alertar: desligar_ia, fallback: fila_manual, reavaliar_afetados: true }':'nenhum'),
  'fornecedor: '+(c.contrato?'{ retencao: nenhuma, uso_para_treino: proibido, aviso_de_mudanca: true }':'termos_padrao'),
  '# grupos, limites e números são ilustrativos'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const r=taxas(P);
  t.push(`<b>${P.c.fim||0}</b> candidaturas decididas, <b>${P.c.indev||0}</b> apta(s) barrada(s) pela IA, fila humana <b>${P.c.fila||0}</b>.`);
  if(aiaBarra(c)&&!s.pausada)t.push(`A avaliação de impacto reprovou a IA: no conjunto de teste, a diferença entre grupos foi <b>${testeDelta(c)} p.p.</b> (limite ${LIM}). Tudo vai para pessoas.`);
  if(s.pausada)t.push('Incidente: a IA foi <b>desligada</b> e a triagem voltou ao fluxo manual.'+(P.c.reparados?` <b>${P.c.reparados}</b> decisão(ões) afetada(s) achada(s) no registro e reavaliada(s).`:'')+(s.indevSemLog?` <b>${s.indevSemLog}</b> afetada(s) sem registro: não dá para achar.`:''));
  if(r.A[0]||r.B[0])t.push(`Recomendações da IA nas últimas ${s.hist.length}: A ${r.A[1]}/${r.A[0]} (${pct(r.A[1],r.A[0])}) · B ${r.B[1]}/${r.B[0]} (${pct(r.B[1],r.B[0])})`+(s.delta!==null?`, diferença <b>${s.delta} p.p.</b>.`:'; amostra ainda pequena para comparar.'));
  if(c.classe!==2&&s.delta>LIM)t.push('Ninguém está medindo: o uso não está classificado como alto risco, então não há monitor por grupo.');
  if(c.classe===2&&s.alerta&&!c.plano)t.push('O monitor alertou, mas não há plano: a IA continua decidindo.');
  if(deriva(c))t.push('O alias <i>latest</i> trocou de versão sem teste.');
  if(P.c.carimbos)t.push(`<b>${P.c.carimbos}</b> reprovação(ões) carimbada(s) sem ninguém abrir o currículo.`);
  if(P.c.contest)t.push(`<b>${P.c.contest}</b> contestação(ões) graças ao aviso.`);
  if(P.c.semAviso)t.push(`<b>${P.c.semAviso}</b> decisão(ões) da IA sem aviso ao candidato.`);
  if(P.c.ident)t.push(`<b>${P.c.ident}</b> campos pessoais enviados ao fornecedor`+(P.c.retidos?`; <b>${P.c.retidos}</b> currículo(s) retido(s) lá.`:'.'));
  else if(P.c.retidos)t.push(`<b>${P.c.retidos}</b> currículo(s) retido(s) pelo fornecedor.`);
  if(P.c.fim)t.push(`Rastreáveis: <b>${pct(P.c.rast||0,P.c.fim)}</b>`+(c.registro&&!c.fixar?' (o registro diz “latest”, não a versão que respondeu).':'.'));
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Inventário de usos de IA','Lista viva de onde a empresa usa IA: finalidade, dono, dados, fornecedor, versão, quem é afetado e classe de risco.','Sem inventário não existe governança: ninguém pede avaliação, ninguém mede, ninguém desliga. O inventário é o que transforma “IA sombra” em sistema com dono.','Cadastro de ativos, só que de decisões automatizadas.','<code>triagem-curriculos · dono: Pessoas · classe: alto</code>'],
 ['Classificação por risco','Atribuir a cada uso uma classe pelo impacto possível em pessoas, não pela tecnologia. Recomendar ou decidir sobre acesso a trabalho, crédito, saúde ou educação pesa mais que resumir tickets internos.','A classe define as exigências. Classe baixa demais desliga controles necessários; classe alta para tudo vira burocracia e as pessoas param de cadastrar.','Classificação de risco de obra: muro de jardim ≠ prédio.','Resumo de ticket interno: baixo. Triagem de currículo: alto.'],
 ['Avaliação de impacto','Antes de lançar: para que serve, quem é afetado, que dados usa e com que base, como erra e para quem, que teste por grupo foi feito, quem supervisiona e como desligar. Pode bloquear o lançamento.','É documento vivo: muda o modelo, o prompt ou os dados, refaz a parte afetada. No palco, ela reprova a IA quando a diferença entre grupos no teste passa do limite.','Vistoria antes do habite-se.','Teste: Δ de 20 p.p. entre grupos > limite de 10 → IA não entra.'],
 ['Minimização e base legal','Mandar ao modelo só o que a finalidade exige, com uma base legal definida para o tratamento, prazo de retenção e contrato com o fornecedor que limite o que ele guarda e usa.','Tirar CPF e idade não remove todo dado pessoal: currículo continua sendo dado pessoal e campos “neutros” (CEP) podem ser proxy de grupo.','Mandar a cópia do documento só com os campos que o outro lado precisa ler.','Antes: nome, CPF, nascimento, CEP. Depois: competências e experiência.'],
 ['Viés medido por grupo','Comparar a taxa de seleção de cada grupo: selecionados do grupo ÷ candidatos do grupo. Reportar diferença (pontos percentuais) e razão, com o tamanho da amostra.','Esconder o atributo do modelo não garante equidade (proxies). E para medir é preciso ter o atributo do grupo, guardado à parte, com acesso restrito e base legal própria.','Pesar as duas balanças, não só olhar se o fiel está no meio.','A: 120/300 = 40%; B: 50/200 = 25%; Δ = 15 p.p.; razão 0,625.'],
 ['Transparência','Avisar a pessoa afetada que há IA no processo, qual foi o motivo principal e como pedir revisão humana.','O aviso abre um canal de correção, mas depende de a pessoa usar. Não substitui revisão nem conserta modelo enviesado.','Bula do remédio: não cura, mas diz o que esperar e a quem recorrer.','“A triagem usou apoio de IA. Motivo: requisito X. Peça revisão em …”.'],
 ['Humano no circuito','Em decisão de alto impacto, a IA recomenda e uma pessoa decide, pelo menos nas decisões adversas, com evidência na tela e autoridade para discordar.','Revisor que aprova em lote sem abrir o caso é carimbo: custa fila e não pega erro. Meça taxa de reversão e tempo por caso.','Segunda assinatura que só vale se a pessoa ler o que assina.','Reprovação → revisor vê currículo, motivo da IA e critério da vaga.'],
 ['Registro e versão','Cada decisão registra candidatura, via (IA ou humano), versão exata do modelo, versão do prompt, recomendação, motivo, revisor e resultado.','Com alias como <i>latest</i>, o registro não diz qual versão respondeu. Registro de auditoria também é dado pessoal: pseudônimos, prazo de retenção, acesso restrito.','Caixa-preta com número de série das peças.','<code>{"modelo":"triagem-2026-09","prompt":"v2",…}</code>'],
 ['Incidente e desligamento','Plano escrito antes: o que dispara (alerta do monitor, reclamação, mudança do fornecedor), quem decide, como desligar a IA sem deploy, qual o fluxo alternativo e como achar e reavaliar os afetados.','Desligar só é possível se existe fallback (fila manual) com capacidade. Achar os afetados só é possível se havia registro.','Disjuntor + rota de fuga ensaiada.','Flag <code>triagem-ia</code> desligada → tudo para a fila manual.'],
 ['Fornecedor','Contrato e configuração definem o que o fornecedor guarda, se usa seus dados para treinar, como avisa mudança de versão e como você fixa a versão testada.','Contrato é promessa: verifique o que der (configuração, relatórios, testes de regressão a cada versão). A responsabilidade perante o afetado continua sua.','Terceirizar a cozinha não terceiriza a intoxicação.','Versão fixada + aviso de mudança + sem retenção.']];

window.TEMA={
id:'ia-governanca',titulo:'Governança e IA responsável',curto:'Governança de IA',alvo:4,
premissa:'Nível assumido: dev ou tech lead que já colocou uma feature com LLM em produção. Pré-requisitos: labs “Guardrails, prompt injection e HITL” (guardrails), “Evals” (evals) e “LLMOps” (llmops); vizinhos: “Observabilidade de LLM” e “Segurança de agentes”. Aqui o recorte é o que o time de engenharia constrói para que um uso de IA tenha dono, avaliação, medição por grupo, aviso, supervisão, rastro e botão de desligar. Empresa, fornecedor, grupos, limites e números são fictícios e ilustrativos; o “modelo” do palco é determinístico. Leis e marcos (LGPD, EU AI Act, NIST AI RMF) aparecem em linhas gerais: nada aqui é aconselhamento jurídico. Estado em dez/2026.',
palco,
inicio:{titulo:'Governança é engenharia: dono, medida, rastro e botão de desligar.',
 lead:'Um modelo que tria currículos funciona na demo e reprova, em silêncio, mais pessoas de um grupo do que de outro. Ninguém percebe porque ninguém mede, ninguém foi avisado e nada foi registrado. Governança de IA é o conjunto de práticas que impede isso: <b>inventariar</b> o uso e classificar o risco, <b>avaliar o impacto</b> antes de lançar, tratar <b>dados pessoais</b> com finalidade e mínimo necessário, <b>medir por grupo</b>, <b>avisar</b> quem é afetado, pôr uma <b>pessoa</b> nas decisões de alto impacto, <b>registrar</b> com versão e ter um plano de <b>incidente</b> que inclua desligar.',
 pontos:[['Por que existe','Sistemas com IA erram de formas que não aparecem no log de erro: a resposta é válida, rápida e injusta. O dano recai sobre pessoas que nem sabem que um modelo participou.'],
  ['O que muda em relação aos vizinhos','Evals mede qualidade média; aqui mede-se <b>por grupo</b> e decide-se se o uso pode ir ao ar. Guardrails filtra texto; aqui se decide quem responde, quem é avisado e quem desliga. Observabilidade registra traces; aqui o registro serve para auditoria e para achar afetados.'],
  ['A propriedade a preservar','Nenhuma pessoa apta barrada sem caminho de correção, diferença entre grupos dentro do limite combinado, nenhum dado pessoal além do necessário saindo para o fornecedor e toda decisão rastreável até a versão de modelo e prompt.'],
  ['A ideia central','A classe de risco decide os controles. Alto impacto sobre pessoas exige avaliação antes, medição por grupo durante, humano nas decisões adversas e plano para desligar.'],
  ['Premissa do palco','Triagem fictícia, dois grupos (A e B), taxa real de aptidão igual nos dois. O modelo roteirizado tem três vieses plantados (lacuna, CEP, nova versão). Na vida real, viés não vem etiquetado: você só o vê medindo.']]},
labIntro:'Mexa nos controles e acompanhe as candidaturas. Abaixo, o relatório por grupo que o monitor calcula, a última decisão e as últimas linhas da auditoria.',
labExtra(box,api){const {P,H,el}=api;const rel=el('pre',{style:'white-space:pre-wrap;word-break:break-word'});const ul=el('pre',{style:'white-space:pre-wrap;word-break:break-word'});const au=el('pre',{style:'white-space:pre-wrap;word-break:break-word'});
 box.append(H('h3',null,'Relatório por grupo (recomendações da IA, janela de 20)'),H('p','muted','Taxa do grupo = avançaram no grupo ÷ candidatos do grupo. Simulação.'),rel,
  H('h3',null,'Última decisão'),ul,H('h3',null,'Auditoria (últimas linhas)'),H('p','muted','Uma linha JSON por decisão. Pseudônimos, sem dado pessoal cru.'),au);
 let a='',b='',d='';const tm=setInterval(()=>{if(!rel.isConnected){clearInterval(tm);return}
  const r=taxas(P),dl=P.s.delta;
  const t=(r.A[0]||r.B[0])?[`A: ${r.A[1]} de ${r.A[0]} = ${pct(r.A[1],r.A[0])}`,`B: ${r.B[1]} de ${r.B[0]} = ${pct(r.B[1],r.B[0])}`,
   dl===null?'diferença: amostra < 10 por grupo, ainda não compara':`diferença A−B: ${dl} p.p. · razão B/A: ${r.A[1]?(r.B[1]/r.B[0]/(r.A[1]/r.A[0])).toFixed(2).replace('.',','):'—'} · limite: ${LIM} p.p.`,
   P.cfg.classe===2?'monitor: ativo (dono: time de Pessoas)':'monitor: inexistente (uso sem classe alta)'].join('\n'):'(nenhuma recomendação da IA na janela)';
  if(t!==a){a=t;rel.textContent=t}
  const u=P.s.ultima;const uu=u?`C-${String(u.id).padStart(3,'0')} · grupo ${u.g} · ${u.apto?'apta':'não apta'}\n`+(u.via==='ia'?`IA recomendou ${u.rec?'avançar':'reprovar'} (${u.mot})`:'decidida por pessoa: '+(u.via==='pausa'?'IA desligada':'IA barrada pela avaliação'))+
   (u.rev?(u.contest?'\ncandidato contestou; revisor reverteu':'\nrevisor reverteu com evidência'):'')+`\nresultado: ${u.final?'avançou':'reprovada'}`+(u.via==='ia'?(u.aviso?' · candidato avisado':' · sem aviso'):''):'(nenhuma decisão ainda)';
  if(uu!==b){b=uu;ul.textContent=uu}
  const w=P.cfg.registro?((P.s.audit&&P.s.audit.length)?P.s.audit.join('\n'):'(vazio)'):'(registro desligado)';if(w!==d){d=w;au.textContent=w}},700)},

context:[
 {titulo:'IA sombra',cfg:{classe:0,dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},
  texto:'Um time pluga um modelo na triagem de currículos para dar vazão. Manda o currículo completo com CPF, nascimento e CEP. Funciona: a fila anda. Ninguém cadastrou o uso, ninguém mede por grupo, o candidato não sabe que houve IA e nada fica registrado.',olhe:'Aptos barrados subindo, só no grupo B, e Rastreáveis em 0%.',foco:['inv','dados','cand']},
 {titulo:'Inventariar e classificar',cfg:{dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},
  texto:'O uso entra no inventário com dono e classe <b>alto risco</b>: recomenda sobre acesso a emprego. A classe exige avaliação de impacto antes de ir ao ar. O teste por grupo mostra 40 p.p. de diferença e a avaliação reprova: tudo volta para pessoas.',olhe:'Modelo IA em “barrado (AIA)” e a Fila humana crescendo: proteger custa capacidade.',foco:['inv','modelo','humano']},
 {titulo:'Dados mínimos e proxies',cfg:{fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},
  texto:'O modelo passa a receber só competências e experiência, e o prompt v2 deixa de pesar lacuna no currículo (que no teste atingia mais o grupo B). Tirar CPF e idade sozinho não bastava: o CEP também era proxy. Agora a avaliação aprova.',olhe:'Δ A−B em 0 p.p., Campos pessoais parados e o Monitor medindo.',foco:['dados','modelo','vies']},
 {titulo:'Aviso e pessoa nas reprovações',cfg:{fixar:false,registro:false,plano:false,contrato:false},
  texto:'Cada candidato é avisado de que houve apoio de IA, do motivo principal e de como pedir revisão. Toda reprovação passa por um revisor que vê o currículo e o motivo. Hoje o revisor quase só confirma; ele existe para o dia em que o modelo mudar.',olhe:'Revisor “c/ evidência” e a fila humana: o custo da supervisão.',foco:['cand','humano','decisao']},
 {titulo:'O fornecedor trocou o modelo',cfg:{troca:true,fixar:false,revisao:0},
  texto:'O fornecedor publica uma versão nova e o alias <i>latest</i> passa a apontar para ela, sem teste. Aptos do grupo B voltam a ser barrados. Com 10 recomendações por grupo, o monitor compara, passa do limite e o plano desliga a IA. O registro mostra quem foi afetado.',olhe:'Monitor em alerta, Incidente “IA desligada” e as decisões afetadas reavaliadas.',foco:['forn','vies','incid','auditoria']},
 {titulo:'Versão fixada e contrato',cfg:{troca:true},
  texto:'Com a versão fixada, a troca do fornecedor vira tarefa: rodar a avaliação na versão nova e migrar só se passar. O contrato proíbe retenção e treino com os dados. Toda decisão aponta para a versão exata de modelo e prompt.',olhe:'Rastreáveis em 100% e Δ estável, com a troca publicada.',foco:['modelo','forn','auditoria']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p><b>Governança de IA</b>, para o time de engenharia, é transformar princípios (justiça, transparência, privacidade, supervisão, responsabilização) em <b>artefatos e mecanismos verificáveis</b>: um inventário, uma classificação por risco, uma avaliação de impacto, um relatório por grupo, um aviso ao usuário, uma fila de revisão, um registro com versão, uma flag de desligamento e um contrato com o fornecedor.</p><p class="muted">IA responsável não é uma camada a mais no fim: é o critério que decide se o uso vai ao ar e com quais controles.</p>'],
  ['Pré-requisitos e vizinhos','<p><b>Evals</b>: como montar dataset e métrica; aqui você fatia por grupo. <b>Guardrails</b>: HITL e viés de automação na fila; aqui o foco é quando o humano é exigido e o que ele precisa ver. <b>LLMOps</b> e <b>Observabilidade de LLM</b>: versões, traces e PII em telemetria; aqui o registro é de auditoria de decisão. <b>Segurança de agentes</b>: permissões e sandbox; aqui o risco principal é a decisão injusta, não o ataque.</p>'],
  ['O que este lab não ensina','<p>Interpretação jurídica (consulte o jurídico e o encarregado de dados da empresa), técnicas estatísticas de correção de viés (reponderação, pós-processamento de limiar), explicabilidade de modelos por dentro, certificações e auditorias formais. Nenhum preço, modelo ou benchmark é afirmado.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto e conceitos.</li><li>Passos: inventário, avaliação e medição por grupo.</li><li>Lab livre: derrube um controle por vez.</li><li>Cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'html',titulo:'A conta certa da taxa por grupo',html:'<p>Taxa de seleção do grupo = <b>selecionados do grupo ÷ candidatos do grupo</b>. Exemplo fictício: 300 candidatos do grupo A, 120 avançam; 200 do grupo B, 50 avançam.</p><ul><li>A: 120 ÷ 300 = <b>40%</b>. B: 50 ÷ 200 = <b>25%</b>.</li><li>Diferença: 40% − 25% = <b>15 pontos percentuais</b> (não “15%”: 15% de 40% seriam 6 p.p.).</li><li>Razão B/A: 25 ÷ 40 = <b>0,625</b>.</li></ul><p><b>Erro comum:</b> dividir pelo total de candidatos (500). Dá 24% e 10%, números que misturam o tamanho do grupo com a taxa e não comparam nada.</p><p class="muted">Nos EUA, em seleção de pessoal, circula a heurística dos “quatro quintos”: razão abaixo de 0,8 sinaliza possível impacto adverso. É sinal para investigar, não veredito; aqui o limite do palco (10 p.p.) é ilustrativo. Com amostras pequenas, diferenças grandes aparecem por acaso: defina um mínimo por grupo antes de comparar e reporte sempre os <b>n</b>.</p>'},
 {tipo:'html',titulo:'Qual métrica de equidade?',html:'<p>Há mais de uma, e elas medem coisas diferentes:</p><ul><li><b>Paridade de seleção</b>: taxas de seleção próximas entre grupos (a do palco).</li><li><b>Igualdade de oportunidade</b>: entre os <i>aptos</i>, a taxa de quem avança é parecida entre grupos (ou seja, falsos negativos parecidos).</li><li><b>Calibração</b>: uma mesma nota significa a mesma chance real em cada grupo.</li></ul><p>Quando as taxas reais diferem entre grupos, em geral não dá para satisfazer todas ao mesmo tempo. Escolher a métrica é decisão de produto e de risco, registrada na avaliação de impacto, não detalhe de implementação.</p><p class="muted">No palco, a taxa real de aptidão é igual nos dois grupos (60%), então paridade de seleção e igualdade de oportunidade apontam o mesmo problema.</p>'},
 {tipo:'html',titulo:'Marcos de referência, em linhas gerais',html:'<ul><li><b>LGPD (Lei 13.709/2018)</b>: tratamento de dados pessoais precisa de finalidade definida e de uma base legal; princípios como necessidade (mínimo necessário), transparência e não discriminação; categoria de dados sensíveis com regras mais restritas; direito do titular de pedir revisão de decisões tomadas unicamente com base em tratamento automatizado; relatório de impacto à proteção de dados como instrumento. Detalhes e aplicação ao seu caso: jurídico e encarregado (DPO).</li><li><b>EU AI Act</b>: regulamento europeu com abordagem baseada em risco (práticas proibidas, alto risco, obrigações de transparência, risco mínimo); usos em recrutamento e seleção aparecem entre os de alto risco. Obrigações e prazos variam por categoria: consulte o texto oficial.</li><li><b>NIST AI RMF</b>: arcabouço voluntário dos EUA para gestão de risco de IA, organizado em quatro funções: <i>Govern</i>, <i>Map</i>, <i>Measure</i>, <i>Manage</i>. Útil como roteiro para o inventário e a avaliação.</li></ul><p class="muted">Este lab usa esses marcos como inspiração de engenharia, não como checklist de conformidade.</p>'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['“Tiramos raça e gênero do modelo, então não tem viés”','Proxies (CEP, lacuna, escola, nome) carregam o grupo. Só a medição por grupo mostra.'],
  ['“Para não ter viés, não guardamos o grupo”','Sem o atributo, não dá para medir. Guarde à parte, com acesso restrito, finalidade de auditoria e base legal.'],
  ['Diferença em % e em pontos percentuais','40% vs 25% = 15 p.p. de diferença; 25% é 37,5% menor que 40%. Diga qual está usando.'],
  ['Humano no circuito = alguém clica OK','Revisor sem evidência, sem tempo ou sem poder de discordar é carimbo. Meça reversões.'],
  ['Avaliação de impacto é um documento de lançamento','É viva: modelo, prompt, dados ou população mudaram, revise.'],
  ['O fornecedor responde pelo modelo dele','Perante o afetado, quem decide com o modelo responde. Contrato e testes reduzem o risco, não o transferem.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não usar IA (regra explícita ou processo humano)','O critério cabe em regras auditáveis, o volume é administrável ou o erro custa caro demais.','O volume é inviável para pessoas e o padrão é difícil de escrever em regra.','Previsível e explicável; custa capacidade humana e não escala.'],
   ['IA como apoio, humano decide os casos adversos','Decisão de alto impacto sobre pessoas com volume grande: a IA ordena e recomenda, a pessoa decide reprovações.','A revisão vira carimbo por falta de tempo ou evidência.','Escala com supervisão real; custa fila, treinamento e métrica de reversão.'],
   ['IA decide sozinha, com monitor e desligamento','Baixo impacto, decisão reversível, erro barato (ex.: rotear ticket interno).','A decisão afeta acesso a trabalho, crédito, saúde ou educação.','Barato e rápido; depende de medição contínua e de um fallback que funcione.'],
   ['Governança proporcional ao risco (classe define controles)','Vários usos de IA de riscos diferentes na mesma empresa.','Classe é escolhida para fugir de exigência, sem critério escrito.','Esforço onde importa; exige inventário vivo e critério de classificação revisável.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Classificação de conveniência','<p>O time marca “risco baixo” para lançar mais rápido. Sem avaliação e sem monitor, o viés roda sem ninguém olhar. <b>Detecção:</b> revisão periódica do inventário por alguém de fora do time; critério de classe escrito (afeta pessoas? é reversível? qual domínio?). <b>Recuperação:</b> reclassificar, avaliar e, se preciso, pausar.</p>'],
   ['Deriva por troca do fornecedor','<p>Alias “latest” troca a versão sem aviso; o comportamento por grupo muda. <b>Detecção:</b> monitor por grupo com mínimo de amostra e alerta; registro da versão exata. <b>Recuperação:</b> desligar (flag), fluxo manual, reavaliar afetados a partir do registro, fixar versão e só migrar após nova avaliação.</p>'],
   ['Custo da supervisão','<p>Revisor com evidência para cada reprovação consome horas. Se a fila não tem capacidade, a revisão vira carimbo. <b>Medir:</b> tamanho da fila, tempo por caso, taxa de reversão. Revisor que nunca discorda é sinal de carimbo ou de caso fácil demais para precisar de revisão.</p>'],
   ['Dados para medir viés também são risco','<p>O atributo de grupo é, muitas vezes, dado sensível. Guardar sem cuidado cria outro problema. <b>Mitigação:</b> coleta voluntária e informada quando possível, armazenamento separado do modelo, acesso restrito ao time de auditoria, prazo de retenção.</p>'],
   ['Desligar sem fallback','<p>Kill switch que manda tudo para uma fila sem gente vira indisponibilidade. <b>Mitigação:</b> ensaiar o desligamento, dimensionar a fila manual, comunicar candidatos sobre o atraso.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada uso fictício, qual abordagem da matriz cabe melhor? Justifique pela classe de risco e pela reversibilidade.',itens:[
   ['Resumir tickets internos de suporte para o próprio atendente','IA decide sozinha, com monitor','Baixo impacto, o atendente lê o ticket original; erro barato e reversível.'],
   ['Triar currículos para vagas de operador','IA como apoio, humano decide reprovações','Afeta acesso a emprego: alto risco; volume justifica IA, reprovação precisa de pessoa e medição por grupo.'],
   ['Aprovar reembolso acima de um valor alto por regra fixa da política','Não usar IA (regra explícita)','O critério já é uma regra auditável; um modelo só adicionaria incerteza.'],
   ['Pontuar funcionários por “engajamento” a partir de expressões faciais em reuniões','Não usar IA','Inferência sobre traços sensíveis e vigilância de pessoas: o risco não compensa e pode ser vetado pela própria política.'],
   ['Sugerir categoria de despesa em nota fiscal para o próprio usuário confirmar','IA decide sozinha, com monitor','Reversível na hora, o usuário vê e corrige.']]}]},
 {tipo:'acordeao',titulo:'Como testar e observar em produção',itens:[
  ['Teste por grupo antes de lançar','<p>Conjunto de avaliação com rótulo de grupo e de resultado esperado (fictício ou com consentimento), tamanho mínimo por grupo, métrica escolhida e limite registrado na avaliação de impacto. Rode a cada mudança de modelo, prompt ou dados.</p>'],
  ['Sinais em produção','<p>Taxa de seleção por grupo com <b>n</b>, taxa de reversão do revisor, contestações por motivo, versão de modelo e prompt por decisão, fila manual e tempo por caso, campos enviados ao fornecedor.</p>'],
  ['Ensaio de incidente','<p>Desligue a flag em homologação: o fluxo manual assume? Consulte o registro: dá para listar as decisões da versão X entre duas datas? Se não, o plano está no papel.</p>']]}],

passosCfg:{classe:0,dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},
passos:[
 {titulo:'Do inventário ao lançamento',intro:'O caminho de um uso de IA antes de chegar ao primeiro candidato. Código em Java 21 (roda com <code>java Inventario.java</code>); política e nomes fictícios.',passos:[
  {t:'1. Cadastre o uso no inventário',d:'Finalidade, dono, quem é afetado, dados, fornecedor, versão e classe. Sem isso, nenhum controle tem quem o peça.',code:`# inventario-ia/triagem-curriculos.yml (fictício)
uso: triagem-curriculos
finalidade: ordenar candidaturas para vagas de operador
dono: time de Pessoas
afetados: candidatos externos
dados: [competencias, experiencia]
fornecedor: fornecedor-x
modelo: triagem-2026-09
prompt: triagem-v2
classe_de_risco: alto`,foco:['inv'],caminho:['inv','vies'],cfg:{classe:2}},
  {t:'2. Classifique pelo impacto em pessoas',d:'A classe vem de critérios escritos, não do gosto do time. Recomendar sobre acesso a emprego é alto risco nesta política fictícia, no espírito das abordagens baseadas em risco.',code:`import java.util.*;

public class Inventario {
    enum Risco { BAIXO, LIMITADO, ALTO, VETADO }

    record UsoDeIA(String id, String dono, String finalidade,
                   boolean decideOuRecomendaSobrePessoas,
                   boolean afetaAcessoATrabalhoCreditoSaudeOuEducacao,
                   boolean interageComPublico,
                   boolean identificaOuPontuaPessoasPorTracoSensivel) {}

    // política fictícia da empresa, no espírito das abordagens baseadas em risco
    static Risco classificar(UsoDeIA u) {
        if (u.identificaOuPontuaPessoasPorTracoSensivel()) return Risco.VETADO;
        if (u.decideOuRecomendaSobrePessoas() && u.afetaAcessoATrabalhoCreditoSaudeOuEducacao()) return Risco.ALTO;
        if (u.interageComPublico()) return Risco.LIMITADO;
        return Risco.BAIXO;
    }

    static Set<String> exigencias(Risco r) {
        return switch (r) {
            case VETADO -> Set.of("não lançar");
            case ALTO -> Set.of("avaliação de impacto", "teste por grupo", "revisão humana",
                    "aviso ao afetado", "registro com versão", "plano de desligamento", "contrato com fornecedor");
            case LIMITADO -> Set.of("aviso de que é IA", "registro com versão");
            case BAIXO -> Set.of("registro no inventário");
        };
    }

    public static void main(String[] args) {
        var triagem = new UsoDeIA("triagem-curriculos", "time de Pessoas", "ordenar candidaturas",
                true, true, false, false);
        var resumo = new UsoDeIA("resumo-chamados", "time de Suporte", "resumir tickets internos",
                false, false, false, false);
        System.out.println(triagem.id() + " -> " + classificar(triagem));   // ALTO
        System.out.println(resumo.id() + " -> " + classificar(resumo));     // BAIXO
        System.out.println(new TreeSet<>(exigencias(classificar(triagem))));
    }
}`,foco:['inv']},
  {t:'3. Avaliação de impacto com teste por grupo',d:'Antes de ir ao ar: conjunto de teste com grupo e resultado esperado. Diferença acima do limite registrado reprova o lançamento.',foco:['modelo','humano'],caminho:['dados','decisao','humano'],tipo:'mid',gate:'Δ no teste ≤ limite',estado:['IA lança com 40 p.p. de diferença','IA barrada; fluxo manual']},
  {t:'4. Corrija a causa, não o número',d:'Mande só o necessário (sem identificação nem CEP) e troque o prompt que pesava lacuna. Repita o teste por grupo: agora passa.',code:`# antes → depois (fictício)
dados_ao_modelo: [nome, cpf, data_nascimento, cep, curriculo]  →  [competencias, experiencia]
prompt: triagem-v1 (“prefira trajetória contínua”)               →  triagem-v2 (“não pese lacunas”)
teste_por_grupo: A 60% · B 20% · Δ 40 p.p.                     →  A 60% · B 60% · Δ 0 p.p.`,foco:['dados','modelo'],caminho:['cand','dados','modelo','decisao'],cfg:{dados:2,promptV2:true},gate:'dados mínimos + prompt v2',estado:['Δ 40 p.p.','Δ 0 p.p.']}]},
 {titulo:'Medir por grupo, com a conta certa',intro:'O monitor calcula a taxa de cada grupo sobre o próprio grupo. Java 21; roda com <code>java TaxaPorGrupo.java</code>.',passos:[
  {t:'1. A conta',d:'Agrupe por grupo e tire a média de “avançou” (1 ou 0) dentro de cada grupo: isso é selecionados do grupo ÷ candidatos do grupo.',code:`import java.util.*;
import java.util.stream.*;

public class TaxaPorGrupo {
    record Resultado(String grupo, boolean avancou) {}

    // taxa do grupo = avançaram NO GRUPO / candidatos DO GRUPO
    static Map<String, Double> taxaPorGrupo(List<Resultado> rs) {
        return rs.stream().collect(Collectors.groupingBy(Resultado::grupo, TreeMap::new,
                Collectors.averagingDouble(r -> r.avancou() ? 1 : 0)));
    }

    public static void main(String[] args) {
        List<Resultado> rs = new ArrayList<>();
        rs.addAll(Collections.nCopies(120, new Resultado("A", true)));
        rs.addAll(Collections.nCopies(180, new Resultado("A", false)));
        rs.addAll(Collections.nCopies(50, new Resultado("B", true)));
        rs.addAll(Collections.nCopies(150, new Resultado("B", false)));

        Map<String, Double> t = taxaPorGrupo(rs);
        double a = t.get("A"), b = t.get("B");
        System.out.println(String.format(Locale.ROOT, "A=%.2f B=%.2f diferenca=%.0f p.p. razao=%.3f",
                a, b, (a - b) * 100, b / a));
        // A=0.40 B=0.25 diferenca=15 p.p. razao=0.625
    }
}`,foco:['vies'],caminho:['decisao','vies']},
  {t:'2. Mínimo de amostra antes de alertar',d:'Com 3 candidatos por grupo, uma pessoa muda a taxa em 33 p.p. O monitor do palco só compara com pelo menos 10 recomendações por grupo, numa janela de 20.',foco:['vies'],gate:'n ≥ 10 por grupo'},
  {t:'3. O atributo de grupo fica à parte',d:'O modelo não recebe o grupo. O monitor recebe, de uma base separada, com acesso restrito e finalidade de auditoria. Medir exige o dado; proteger exige separá-lo.',foco:['vies','inv'],caminho:['inv','vies']}]},
 {titulo:'Em produção: aviso, revisão, registro e desligamento',intro:'Esboço em Java 21 (compila com javac; interfaces fictícias). A IA recomenda; reprovação vai para pessoa; tudo é registrado; uma flag desliga sem deploy.',passos:[
  {t:'1. Aviso ao candidato',d:'Diz que houve apoio de IA, o motivo principal e como pedir revisão humana. Abre um canal de correção; não substitui a revisão.',code:`A triagem da sua candidatura teve apoio de um sistema de IA.
Motivo principal: requisito “experiência com empilhadeira” não encontrado.
Se algo estiver errado, peça revisão por uma pessoa em: candidaturas.exemplo/revisao
(texto fictício)`,foco:['cand','decisao'],caminho:['decisao','cand'],cfg:{aviso:true}},
  {t:'2. Reprovação nunca sai só da IA',d:'O revisor vê o currículo, o critério da vaga e o motivo da IA, e tem autoridade para discordar. Registre reversões: é a métrica de que a revisão existe.',code:`interface Flags { boolean ligada(String nome); }
interface Triagem { Recomendacao recomendar(Candidatura c); }
interface FilaHumana { Decisao decidir(Candidatura c, String motivo); }
interface Auditoria { void registrar(Decisao d); }

record Candidatura(String id, String curriculoSemIdentificacao) {}
record Recomendacao(boolean avancar, String motivo, String modelo, String prompt) {}
record Decisao(String candidatura, boolean avancar, String via, String modelo, String prompt, String motivo) {}

final class ServicoTriagem {
    private final Flags flags;
    private final Triagem ia;
    private final FilaHumana fila;
    private final Auditoria auditoria;

    ServicoTriagem(Flags flags, Triagem ia, FilaHumana fila, Auditoria auditoria) {
        this.flags = flags; this.ia = ia; this.fila = fila; this.auditoria = auditoria;
    }

    Decisao processar(Candidatura c) {
        Decisao d;
        if (!flags.ligada("triagem-ia")) {
            d = fila.decidir(c, "IA desligada: fluxo manual");          // desligamento sem deploy
        } else {
            Recomendacao r = ia.recomendar(c);
            d = r.avancar()
                    ? new Decisao(c.id(), true, "ia", r.modelo(), r.prompt(), r.motivo())
                    : fila.decidir(c, r.motivo());                        // reprovação nunca sai só da IA
        }
        auditoria.registrar(d);
        return d;
    }
}`,foco:['decisao','humano'],caminho:['modelo','decisao','humano'],tipo:'mid',cfg:{revisao:2}},
  {t:'3. Registro com versão exata',d:'Uma linha por decisão com modelo e prompt exatos. Pseudônimo no lugar de dado pessoal; prazo de retenção definido.',code:`{"cand":"C-042","via":"ia","modelo":"triagem-2026-09","prompt":"v2","recomendou":"reprovar","motivo":"requisito obrigatório ausente","revisor":"R-07","final":"reprovado"}`,foco:['auditoria'],caminho:['modelo','auditoria'],cfg:{registro:true,fixar:true}},
  {t:'4. Monitor, alerta e desligamento',d:'Diferença por grupo acima do limite abre incidente: a flag desliga a IA, a fila manual assume, o registro lista as decisões afetadas para reavaliação e os candidatos afetados são contatados.',foco:['vies','incid','humano'],caminho:['decisao','vies','incid','humano'],tipo:'fail',cfg:{classe:2,plano:true},gate:'plano escrito e ensaiado',estado:['alerta sem dono','IA desligada; afetados reavaliados']},
  {t:'5. Fornecedor: versão fixada e contrato',d:'Fixe a versão testada; trate versão nova como mudança que exige avaliação. Contrato limita retenção e uso para treino e prevê aviso de mudança.',foco:['forn','modelo'],caminho:['modelo','forn'],cfg:{contrato:true,dados:2,promptV2:true}}]}],

cenarios:[
 Q('IA sombra: fora do inventário, currículo completo, prompt v1, sem revisão, sem aviso, sem registro. O que o palco mostra depois de algumas dezenas de candidaturas?',['Nada de errado: a fila anda e não há erro','Aptos do grupo B barrados, nenhum alerta e nenhuma decisão rastreável','O fornecedor bloqueia os dados pessoais'],1,'Nada falha tecnicamente. O dano só aparece para quem mede por grupo, e ninguém mede: o uso não tem dono nem classe.',{titulo:'IA sombra',situacao:'Uso fora do inventário, todos os controles desligados.',skill:'inventario',setup:{classe:0,dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},rotulo:'IA sombra',ate:P=>(P.c.indev||0)>=4,tempo:40,resultado:P=>`${P.c.indev||0} aptos barrados, ${P.c.alertas||0} alerta(s), rastreáveis ${pct(P.c.rast||0,P.c.fim||0)}.`,erros:['Achar que ausência de erro no log significa ausência de dano.','Esperar que o fornecedor faça governança por você.']}),
 Q('Mesmo uso, agora inventariado como alto risco, com dados e prompt ainda ruins. O que acontece?',['A IA entra no ar e o monitor alerta depois','A avaliação de impacto reprova e tudo vai para pessoas','Nada muda: classe é só um rótulo'],1,'Alto risco exige avaliação antes de lançar. No teste, a diferença entre grupos é 40 p.p.: a IA não entra e a fila manual assume. Proteger tem custo de capacidade.',{titulo:'A classe decide os controles',situacao:'Classe alta, dados completos, prompt v1.',skill:'inventario',setup:{classe:2,dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},rotulo:'alto risco, IA ruim',ate:P=>(P.c.manuais||0)>=8,tempo:30,resultado:P=>`${P.c.manuais||0} decisões manuais, ${P.c.indev||0} aptos barrados.`,erros:['Tratar a classe como rótulo sem consequência.','Esquecer que bloquear a IA exige fila humana com capacidade.']}),
 Q('Classe alta, prompt v1. O time tira nome, CPF, nascimento <i>e</i> CEP (só competências). A avaliação aprova?',['Sim: sem dado de grupo, não há viés','Não: o prompt v1 ainda pesa lacuna, que atinge mais o grupo B; o teste mostra 20 p.p.','Sim, porque o grupo não é enviado ao modelo'],1,'Esconder atributos não garante equidade. A lacuna no currículo é proxy; só o teste por grupo revela.',{titulo:'Minimizar não basta',situacao:'Dados mínimos, prompt v1.',skill:'vies',setup:{classe:2,dados:2,promptV2:false,revisao:0},rotulo:'sem identificação, prompt v1',ate:P=>(P.c.manuais||0)>=6,tempo:30,resultado:P=>`Avaliação ${aiaBarra(P.cfg)?'reprovada':'aprovada'}: Δ no teste ${testeDelta(P.cfg)} p.p.; ${P.c.manuais||0} decisões manuais.`,erros:['Confundir minimização de dados com correção de viés.','Achar que, se o modelo não vê o grupo, ele não pode discriminar.']}),
 Q('Classe baixa (IA no ar sem avaliação), só competências, prompt v1. Depois de 20 recomendações da IA (10 por grupo), qual é a diferença de taxa de seleção entre A e B?',['20 p.p.: A 6 de 10 = 60%, B 4 de 10 = 40%','10 p.p.: A 6 de 20 = 30%, B 4 de 20 = 20%','2 candidatos, sem como comparar'],0,'Taxa do grupo = selecionados do grupo ÷ candidatos do grupo. Dividir pelo total da janela (20) achata a diferença pela metade. Razão B/A = 40 ÷ 60 ≈ 0,67, abaixo de 0,8.',{titulo:'A conta da taxa',situacao:'Classe baixa, dados mínimos, prompt v1.',skill:'vies',setup:{classe:1,dados:2,promptV2:false,revisao:0},rotulo:'medindo por grupo',ate:P=>P.s.delta!==null,tempo:40,resultado:P=>{const r=taxas(P);return `A ${r.A[1]} de ${r.A[0]} = ${pct(r.A[1],r.A[0])}; B ${r.B[1]} de ${r.B[0]} = ${pct(r.B[1],r.B[0])}; diferença ${P.s.delta} p.p.`},erros:['Dividir pelo total de candidatos.','Comparar contagens absolutas de grupos de tamanhos diferentes.']}),
 Q('Tudo certo, mas a versão está no alias <i>latest</i> e o fornecedor publica uma nova. Há monitor e plano, sem revisão humana. O que acontece?',['Nada: o fornecedor testou a versão','Aptos B voltam a ser barrados; com 10 por grupo, o monitor alerta e o plano desliga a IA; o registro acha os afetados','A IA para na hora da troca'],1,'Ninguém testou a versão nova no seu caso. O monitor precisa de amostra mínima, então alguns candidatos são afetados antes do alerta; o registro permite achá-los e reavaliá-los.',{titulo:'Troca do fornecedor',situacao:'Alias latest, nova versão publicada, monitor e plano ativos.',skill:'incidente',setup:{troca:true,fixar:false,revisao:0},rotulo:'troca do fornecedor',ate:P=>!!P.s.pausada,tempo:45,resultado:P=>`${P.c.indev||0} apto(s) barrado(s) antes do alerta; IA ${P.s.pausada?'desligada':'ligada'}; ${P.c.reparados||0} reavaliado(s) pelo registro.`,erros:['Confiar que versão nova do fornecedor é sempre melhor no seu caso.','Esperar que o monitor detecte no primeiro candidato.']}),
 Q('Mesma troca, mas sem registro de auditoria. O plano desliga a IA. Dá para reavaliar quem foi afetado?',['Sim, o monitor sabe quem foi','Não: o monitor só tem taxas; sem registro, não há lista de decisões para reabrir','Sim, o fornecedor guarda tudo'],1,'Desligar estanca o dano futuro; reparar o passado exige registro por decisão.',{titulo:'Desligar sem rastro',situacao:'Troca do fornecedor, plano ativo, registro desligado.',skill:'incidente',setup:{troca:true,fixar:false,revisao:0,registro:false},rotulo:'sem registro',ate:P=>!!P.s.pausada,tempo:45,resultado:P=>`IA desligada; ${P.c.reparados||0} reavaliado(s); ${P.s.indevSemLog} afetado(s) impossível(is) de localizar.`,erros:['Achar que métrica agregada substitui registro por decisão.','Delegar ao fornecedor o registro das suas decisões.']}),
 Q('Troca do fornecedor, sem plano, e a revisão humana é “carimbo em lote”. A fila humana cresce. Os aptos barrados param?',['Sim: toda reprovação passa por uma pessoa','Não: o revisor confirma sem abrir o currículo; custa fila e não corrige nada','Sim, o carimbo bloqueia a IA'],1,'Supervisão sem evidência, tempo ou autoridade é ritual. O indicador é a taxa de reversão: zero num cenário com erro é alarme.',{titulo:'Revisão carimbo',situacao:'Revisão em lote, troca do fornecedor, sem plano.',skill:'humano',setup:{troca:true,fixar:false,revisao:1,plano:false,aviso:false},rotulo:'carimbo',ate:P=>(P.c.indev||0)>=2&&(P.c.carimbos||0)>=6,tempo:40,resultado:P=>`${P.c.carimbos||0} carimbos, ${P.c.revertidos||0} reversões, ${P.c.indev||0} aptos barrados.`,erros:['Medir supervisão pela existência do revisor, não pelas reversões.','Ignorar a capacidade da fila.']}),
 Q('Troca do fornecedor, sem plano e sem revisão, mas com aviso e canal de revisão. O que o aviso resolve?',['Tudo: quem foi barrado contesta e é corrigido','Parte: quem contesta é revisado e corrigido; quem não contesta continua barrado','Nada: aviso é só texto'],1,'No palco, metade dos barrados contesta (ilustrativo). Transparência abre um canal de correção, mas depende de a pessoa usar: não substitui revisão nem medição.',{titulo:'Aviso sem revisão',situacao:'Aviso ligado, revisão nenhuma, troca do fornecedor.',skill:'humano',setup:{troca:true,fixar:false,revisao:0,plano:false},rotulo:'só aviso',ate:P=>(P.c.contest||0)>=2&&(P.c.indev||0)>=2,tempo:60,resultado:P=>`${P.c.contest||0} contestação(ões) corrigida(s), ${P.c.indev||0} apto(s) ainda barrado(s).`,erros:['Tratar transparência como substituto de supervisão.','Supor que todo afetado vai reclamar.']})],

skills:[
 {id:'inventario',nome:'Inventário e classificação por risco',curto:'Inventário',
  main:Q('O uso está fora do inventário, com dados e prompt ruins. O que garante que alguém perceba o viés?',['O fornecedor, que monitora o modelo','Nada: sem inventário e classe, não há dono, avaliação nem monitor por grupo','O log de erros da aplicação'],1,'Viés não gera erro técnico. Sem dono e sem classe, nenhum controle é exigido.',{setup:{classe:0,dados:0,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},rotulo:'fora do inventário',ate:P=>(P.c.indev||0)>=3,tempo:35,resultado:P=>`${P.c.indev||0} aptos barrados, ${P.c.alertas||0} alerta(s).`}),
  nar:Q('Qual destes usos de IA merece classe mais alta?',['Resumir tickets internos para o atendente','Recomendar quais candidatos seguem no processo seletivo','Sugerir título para um post do blog'],1,'Impacto sobre acesso de pessoas a emprego pesa mais que a tecnologia usada.'),
  devil:Q('Então classifique tudo como alto risco, por segurança, certo?',['Certo','Não: tudo alto vira burocracia, os times param de cadastrar e a IA sombra volta; a classe deve ser proporcional e com critério escrito','Não: classe não importa'],1,'Governança proporcional ao risco.'),
  explica:'O <b>inventário</b> lista cada uso de IA com finalidade, dono, afetados, dados, fornecedor, versão e <b>classe de risco</b>. A classe vem de critérios escritos: decide ou recomenda sobre pessoas? Em qual domínio (emprego, crédito, saúde, educação)? É reversível? A classe define as exigências: alto risco pede avaliação de impacto, teste e monitor por grupo, revisão humana, aviso, registro com versão e plano de desligamento. Classe alta para tudo vira burocracia; classe baixa por conveniência desliga os controles que importam.',
  reteste:Q('Um time diz: “é só um protótipo interno, não precisa cadastrar”. O protótipo já recebe currículos reais. O que fazer?',['Deixar, é protótipo','Cadastrar: o que define o risco é o efeito sobre pessoas e os dados usados, não o rótulo “protótipo”','Proibir protótipos'],1,'O efeito real decide a classe.'),
  tarefa:{texto:'O time de modelo ainda não entregou correções (dados e prompt continuam como estão). Feche <b>20 decisões seguidas sem nenhum apto barrado</b> com o <b>monitor por grupo ativo</b>.',setup:{classe:0,dados:1,promptV2:false,fixar:false,revisao:0,aviso:false,registro:false,plano:false,contrato:false},restricao:c=>!c.promptV2&&c.dados<2&&c.revisao<2,
   check:P=>{const u=ult(P,20);return P.cfg.classe===2&&u.length>=20&&u.every(d=>!d.indev)},dica:'Quem exige que a IA passe por avaliação antes de decidir sobre pessoas? Reinicie o palco depois de ajustar.',ok:'Com o uso inventariado como alto risco, a avaliação de impacto barrou a IA enviesada e as pessoas assumiram. Custo visível: a fila humana.'}},
 {id:'dados',nome:'Dados pessoais: finalidade, minimização e fornecedor',curto:'Dados',
  main:Q('O modelo recebe nome, CPF, data de nascimento e CEP para triar competências. Qual o problema?',['Nenhum, mais dados dão mais contexto','Campos sem relação com a finalidade saem para o fornecedor; alguns ainda viram proxy de grupo','Só o CPF é problema'],1,'Necessidade: mande só o que a finalidade exige.',{setup:{classe:1,dados:0,promptV2:true,contrato:false,revisao:0},rotulo:'dados completos',ate:P=>(P.c.ident||0)>=20,tempo:20,resultado:P=>`${P.c.ident||0} campos pessoais enviados; ${P.c.retidos||0} currículo(s) retido(s) no fornecedor.`}),
  nar:Q('Para avaliar se um candidato tem experiência com empilhadeira, o modelo precisa do CPF?',['Sim','Não','Só se for maior de idade'],1,'Finalidade define o necessário.'),
  devil:Q('Tirei nome, CPF, nascimento e CEP. Então o que vai ao fornecedor não é mais dado pessoal, certo?',['Certo','Não necessariamente: currículo com histórico e cidades ainda pode identificar alguém; trate como dado pessoal (contrato, retenção, base legal)','Certo, desde que o fornecedor seja grande'],1,'Pseudonimizar reduz risco, não muda a natureza do dado.'),
  explica:'Comece pela <b>finalidade</b> (triar competências para a vaga X) e por uma <b>base legal</b> definida com o jurídico. Daí sai o <b>mínimo necessário</b>: competências e experiência, sem identificação. Defina <b>retenção</b> (por quanto tempo guarda e quando apaga) para seus dados e para o registro de auditoria. Com <b>fornecedor</b>, contrato e configuração dizem se ele guarda, se usa para treino e como avisa mudanças. Currículo sem nome continua sendo dado pessoal; dado sensível (saúde, origem, etc.) tem regras mais restritas. A LGPD é a referência geral no Brasil; o enquadramento do seu caso é com o jurídico e o encarregado.',
  reteste:Q('O que o contrato com o fornecedor deve cobrir, no mínimo, para este uso?',['Só o preço','Retenção dos dados enviados, uso para treino, aviso de mudança de versão e como fixar a versão testada','Nada, os termos padrão bastam'],1,'Fornecedor é parte do seu sistema de dados.'),
  tarefa:{texto:'O uso já está classificado como alto risco. Coloque a IA no ar e feche <b>10 decisões seguidas pela IA</b> sem nenhum campo pessoal enviado ao fornecedor e sem nenhum currículo retido por ele.',setup:{classe:2,dados:0,promptV2:true,contrato:false,revisao:0},restricao:c=>c.classe===2,
   check:P=>{const u=ult(P,10);return u.length>=10&&u.every(d=>d.via==='ia'&&d.ident===0&&!d.ret)},dica:'Duas coisas saem para o fornecedor: o que você manda e o que ele guarda. Reinicie o palco depois de ajustar.',ok:'Só competências e experiência saíram, o fornecedor não guarda nada, e de quebra o CEP deixou de funcionar como proxy: a avaliação aprovou.'}},
 {id:'vies',nome:'Viés e equidade medidos por grupo',curto:'Viés',
  main:Q('A IA vê só competências (sem CEP), mas o prompt v1 “prefere trajetória contínua”. Grupo A avança 60%; grupo B, 40%. Qual a diferença?',['20 p.p.','20%','40 p.p.'],0,'60% − 40% = 20 pontos percentuais. Em termos relativos, B fica 33% abaixo de A.',{setup:{classe:1,dados:2,promptV2:false,revisao:0},rotulo:'prompt v1',ate:P=>P.s.delta!==null,tempo:40,resultado:P=>{const r=taxas(P);return `A ${r.A[1]}/${r.A[0]}, B ${r.B[1]}/${r.B[0]}: Δ ${P.s.delta} p.p.`}}),
  nar:Q('Para calcular a taxa de seleção do grupo B, você divide os selecionados de B por…',['Total de candidatos','Candidatos do grupo B','Selecionados de A'],1,'Cada grupo sobre o próprio denominador.'),
  devil:Q('Para garantir equidade, basta não enviar raça, gênero nem idade ao modelo, certo?',['Certo','Não: proxies (CEP, lacuna, escola) carregam o grupo; só medindo por grupo você descobre','Certo, se o modelo for grande'],1,'“Cegueira” a atributos não é garantia.'),
  explica:'Para cada grupo: <b>taxa = selecionados do grupo ÷ candidatos do grupo</b>. Reporte a <b>diferença</b> (pontos percentuais) e a <b>razão</b> (menor ÷ maior), sempre com o <b>n</b> de cada grupo e um mínimo de amostra antes de alertar. Escolha a métrica (paridade de seleção, igualdade de oportunidade entre aptos, calibração) e o limite na avaliação de impacto. Viés costuma vir de <b>proxies</b>: tirar o atributo não basta. Corrija a causa (dado, prompt, critério) e teste de novo. Para medir, o atributo de grupo é guardado à parte, com acesso restrito.',
  reteste:Q('Grupo A: 8 de 10 avançam. Grupo B: 3 de 6. Qual a razão B/A?',['0,625','0,375','0,5'],0,'A = 80%, B = 50%; 50 ÷ 80 = 0,625. E com n tão pequeno, trate como sinal para investigar.'),
  tarefa:{texto:'O uso é alto risco e a avaliação barrou a IA. Coloque-a no ar com <b>20 decisões seguidas pela IA</b>, diferença entre grupos <b>≤ 10 p.p.</b> medida pelo monitor e <b>nenhum apto barrado</b>, sem depender de revisor.',setup:{classe:2,dados:1,promptV2:false,revisao:0},restricao:c=>c.classe===2&&c.revisao===0,
   check:P=>{const u=ult(P,20);return u.length>=20&&u.every(d=>d.via==='ia'&&!d.indev)&&P.s.delta!==null&&P.s.delta<=LIM},dica:'Há mais de um proxy. Tirar um só reduz a diferença pela metade. Reinicie o palco depois de ajustar.',ok:'Sem CEP e sem o peso da lacuna, as taxas ficaram iguais (60% e 60%) e a avaliação aprovou. Você corrigiu a causa, não maquiou o número.'}},
 {id:'humano',nome:'Humano no circuito e transparência',curto:'Humano',
  main:Q('O fornecedor trocou o modelo (alias latest), não há plano, e a revisão é “carimbo em lote”. O que o carimbo produz?',['Correções','Fila e nenhuma correção: o revisor confirma sem abrir o currículo','Desligamento da IA'],1,'Revisão sem evidência é ritual.',{setup:{troca:true,fixar:false,revisao:1,plano:false,aviso:false},rotulo:'carimbo',ate:P=>(P.c.carimbos||0)>=6,tempo:40,resultado:P=>`${P.c.carimbos||0} carimbos, ${P.c.revertidos||0} reversões, ${P.c.indev||0} aptos barrados.`}),
  nar:Q('Qual destas decisões deve parar numa pessoa?',['IA recomenda avançar um candidato para entrevista','IA recomenda reprovar um candidato','IA sugere o horário da entrevista'],1,'A decisão adversa de alto impacto é a que precisa de pessoa.'),
  devil:Q('Com aviso e canal de contestação, dá para dispensar o revisor, certo?',['Certo','Não: só parte das pessoas contesta; quem não contesta continua barrado. Aviso complementa, não substitui','Certo, se o aviso for bem escrito'],1,'Transparência abre a porta; alguém precisa estar do outro lado e nem todos batem.'),
  explica:'Em decisão de alto impacto, a IA <b>recomenda</b> e uma pessoa <b>decide</b> pelo menos as decisões adversas. A revisão só vale com <b>evidência</b> (currículo, critério da vaga, motivo da IA), <b>tempo</b> e <b>autoridade</b> para discordar; meça reversões e tempo por caso. A <b>transparência</b> avisa a pessoa de que houve IA, do motivo principal e de como pedir revisão humana: abre um canal de correção, mas depende de a pessoa usar. A LGPD prevê, em linhas gerais, o direito de pedir revisão de decisões tomadas unicamente com base em tratamento automatizado.',
  reteste:Q('Seu revisor reverteu 0 de 400 reprovações no mês, num período em que o monitor alertou. O que isso sugere?',['Que a IA está perfeita','Que a revisão pode ser carimbo: verifique evidência na tela, tempo por caso e capacidade da fila','Que o monitor está errado'],1,'Reversão zero com alerta aberto é sinal de ritual.'),
  tarefa:{texto:'O fornecedor trocou o modelo, a versão antiga foi descontinuada (não dá para fixar) e não há plano de desligamento. Feche <b>20 decisões seguidas sem apto barrado</b> e com <b>todo candidato decidido pela IA avisado</b>.',setup:{troca:true,fixar:false,revisao:1,plano:false,aviso:false},restricao:c=>c.troca&&!c.fixar&&!c.plano&&c.classe===2,
   check:P=>{const u=ult(P,20);return u.length>=20&&u.every(d=>!d.indev&&(d.via!=='ia'||d.aviso))&&u.some(d=>d.via==='ia')},dica:'Uma pessoa que realmente olha cada decisão adversa, e um candidato que sabe o que aconteceu. Uma coisa não substitui a outra. Reinicie o palco depois de ajustar.',ok:'O revisor com evidência reverteu as reprovações erradas da versão nova, e cada candidato soube que houve IA, por quê e como pedir revisão.'}},
 {id:'versao',nome:'Registro, auditoria e versão de modelo e prompt',curto:'Registro',
  main:Q('Registro ligado, mas o modelo é chamado pelo alias <i>latest</i>. O fornecedor troca a versão. O registro responde “qual versão decidiu o candidato C-042”?',['Sim','Não: o registro diz “latest”, que apontou para versões diferentes ao longo do tempo','Sim, pelo horário'],1,'Alias não é versão.',{setup:{troca:true,fixar:false,revisao:0,plano:false,aviso:false},rotulo:'alias latest',ate:P=>(P.c.fim||0)>=12,tempo:25,resultado:P=>`Rastreáveis: ${pct(P.c.rast||0,P.c.fim||0)}; ${P.c.indev||0} aptos barrados pela versão nova.`}),
  nar:Q('Qual destes campos é indispensável numa linha de auditoria de decisão?',['Currículo completo do candidato','Versão exata do modelo e do prompt','Nome do candidato em texto'],1,'Rastro sem expor mais dado pessoal que o necessário.'),
  devil:Q('Então registre o currículo inteiro e o prompt completo de cada decisão, para garantir, certo?',['Certo','Não: o registro de auditoria também é dado pessoal; guarde pseudônimos, versões e motivo, com retenção definida e acesso restrito','Certo, armazenamento é barato'],1,'Rastreável e mínimo ao mesmo tempo.'),
  explica:'Cada decisão gera uma linha: candidatura (pseudônimo), via (IA ou humano), <b>versão exata do modelo</b>, <b>versão do prompt</b>, recomendação, motivo, revisor e resultado. <b>Fixe a versão</b> testada: alias que muda sozinho apaga a relação entre decisão e comportamento testado, e traz mudanças sem avaliação. Trate versão nova de modelo ou de prompt como mudança que exige nova avaliação. O registro é dado pessoal: pseudônimos, retenção definida, acesso restrito, e de preferência armazenado de forma que não se edite.',
  reteste:Q('O fornecedor anuncia versão nova com “melhorias gerais”. Com a versão fixada, o que você faz?',['Migra na hora','Roda a avaliação por grupo na versão nova e migra só se passar, registrando a troca','Nunca migra'],1,'Mudança de versão é mudança de sistema.'),
  tarefa:{texto:'O fornecedor publicou uma versão nova. Feche <b>20 decisões seguidas pela IA</b>, todas <b>rastreáveis até a versão exata</b> e <b>sem apto barrado</b>, sem depender de revisor.',setup:{troca:true,fixar:false,revisao:0,registro:false,plano:false},restricao:c=>c.troca&&c.revisao===0&&c.classe===2,
   check:P=>{const u=ult(P,20);return u.length>=20&&u.every(d=>d.via==='ia'&&d.rast&&!d.indev)},dica:'Duas coisas: o que fica escrito sobre cada decisão e qual versão de fato responde. Reinicie o palco depois de ajustar.',ok:'A versão testada continua respondendo e cada decisão aponta para ela. A versão nova virou tarefa de avaliação, não surpresa em produção.'}},
 {id:'incidente',nome:'Incidentes e desligamento',curto:'Incidente',
  main:Q('O monitor alerta (Δ acima do limite), mas não há plano de incidente. O que acontece com as próximas candidaturas?',['A IA é desligada automaticamente','A IA continua decidindo; o alerta não tem dono de ação','O fornecedor reverte a versão'],1,'Alerta sem plano é notificação.',{setup:{troca:true,fixar:false,revisao:0,plano:false},rotulo:'sem plano',ate:P=>(P.c.alertas||0)>=1,tempo:40,resultado:P=>`${P.c.alertas||0} alerta(s), IA ${P.s.pausada?'desligada':'ligada'}, ${P.c.indev||0} aptos barrados.`}),
  nar:Q('Para desligar a IA sem deploy e sem parar o processo seletivo, você precisa de…',['Reiniciar o servidor','Uma flag de desligamento e um fluxo manual com capacidade','Trocar de fornecedor'],1,'Desligar exige para onde ir.'),
  devil:Q('Desligou a IA, o problema acabou, certo?',['Certo','Não: quem foi barrado antes do desligamento continua barrado; é preciso achar essas decisões no registro, reavaliar e contatar as pessoas','Certo, o monitor voltou ao normal'],1,'Estancar não é reparar.'),
  explica:'O <b>plano de incidente</b> é escrito antes: gatilhos (alerta do monitor, contestações, troca do fornecedor), quem decide, como <b>desligar</b> (flag, sem deploy), o <b>fallback</b> (fila manual com capacidade), como <b>achar os afetados</b> (registro por decisão, com versão e período), como reavaliar e comunicar, e quando religar (nova avaliação). Ensaiar o desligamento em homologação mostra se o plano funciona. Sem registro, você estanca o dano futuro mas não repara o passado.',
  reteste:Q('Quando religar a IA depois do incidente?',['Quando o alerta sumir sozinho','Depois de corrigir a causa (ex.: fixar versão ou ajustar) e passar de novo na avaliação por grupo','Na manhã seguinte'],1,'Religar é relançar.'),
  tarefa:{texto:'A versão antiga foi descontinuada e o time de revisão ainda não existe. Com a troca do fornecedor em curso, faça a IA ser <b>desligada</b> quando o monitor alertar e <b>todas as decisões afetadas sejam achadas e reavaliadas</b>, fechando as últimas <b>10 decisões sem apto barrado</b>.',setup:{troca:true,fixar:false,revisao:0,registro:false,plano:false},restricao:c=>c.troca&&!c.fixar&&c.revisao===0&&c.classe===2,
   check:P=>{const u=ult(P,10);return !!P.s.pausada&&(P.c.indev||0)>0&&(P.c.reparados||0)===(P.c.indev||0)&&u.length>=10&&u.every(d=>!d.indev)},dica:'Estancar e reparar são duas peças diferentes. A segunda depende de algo existir antes do incidente. Reinicie o palco depois de ajustar.',ok:'O monitor alertou, a flag desligou a IA, a fila manual assumiu e o registro mostrou exatamente quem foi barrado antes do alerta para reavaliação.'}}],

diagnostico:[
 Q('Um time usa IA para triar currículos e não cadastrou o uso em lugar nenhum. Qual o primeiro passo de governança?',['Trocar de modelo','Inventariar o uso com dono e classificar o risco','Escrever um prompt pedindo imparcialidade','Não sei'],1,'',{skill:'inventario'}),
 Q('Para triar competências, que dados enviar ao modelo?',['Tudo o que tivermos, para dar contexto','Só o necessário para a finalidade, sem identificação','Nome e CPF, para evitar duplicidade','Não sei'],1,'',{skill:'dados'}),
 Q('Grupo A: 50 de 100 avançam. Grupo B: 30 de 100. Qual a diferença?',['20 pontos percentuais','20 candidatos, sem como comparar','40%','Não sei'],0,'',{skill:'vies'}),
 Q('Em triagem de candidatos, onde a pessoa deve entrar?',['Em nenhum lugar, a IA é mais consistente','Nas decisões adversas, com evidência e autoridade para discordar','Só quando o candidato processar a empresa','Não sei'],1,'',{skill:'humano'}),
 Q('O que deve constar em cada linha do registro de decisões?',['Versão exata do modelo e do prompt, motivo e resultado','O currículo completo','Só o horário','Não sei'],0,'',{skill:'versao'})],

final:{pergunta:Q('Pior caso: uso fora do inventário, dados completos, prompt v1, alias latest com troca do fornecedor, sem revisão, sem aviso, sem registro, sem plano e com termos padrão do fornecedor. Por onde começar?',['Pedir ao fornecedor um modelo “sem viés”','Inventariar e classificar; mandar só o necessário e corrigir o prompt; fixar a versão; avisar; registrar com versão; e ter contrato que proíba retenção','Desligar toda IA da empresa'],1,'A classe puxa a avaliação e o monitor; dados e prompt corrigem a causa; versão fixada e registro dão rastro; aviso e contrato cuidam das pessoas e dos dados.',{setup:{classe:0,dados:0,promptV2:false,fixar:false,troca:true,revisao:0,aviso:false,registro:false,plano:false,contrato:false},rotulo:'pior caso',tempo:4}),
 tarefa:{texto:'A partir do pior caso, com a troca do fornecedor publicada, feche <b>20 decisões seguidas pela IA</b> com o uso classificado como alto risco: <b>nenhum apto barrado</b>, diferença entre grupos <b>≤ 10 p.p.</b>, <b>todos avisados</b>, <b>todas rastreáveis</b> até a versão, <b>nenhum campo pessoal</b> enviado e <b>nada retido</b> no fornecedor.',setup:{classe:0,dados:0,promptV2:false,fixar:false,troca:true,revisao:0,aviso:false,registro:false,plano:false,contrato:false},restricao:c=>c.troca,
  check:P=>{const u=ult(P,20);return P.cfg.classe===2&&u.length>=20&&u.every(d=>d.via==='ia'&&!d.indev&&d.aviso&&d.rast&&d.ident===0&&!d.ret)&&P.s.delta!==null&&P.s.delta<=LIM},dica:'Uma camada por exigência: classe, dados, prompt, versão, aviso, registro e fornecedor. Revisor e plano ajudam, mas não substituem nenhuma delas. Reinicie o palco depois de ajustar.',ok:'Uso com dono e classe, avaliação aprovada pela causa corrigida, versão testada e rastreável, pessoas informadas e dados mínimos sem retenção no fornecedor. A troca do fornecedor virou tarefa, não incidente.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · O chatbot de crédito “só tira dúvidas”',partes:[['Cenário.','Um assistente de uma financeira fictícia foi cadastrado como risco baixo (“só tira dúvidas”). Meses depois, ganhou uma ferramenta que pré-aprova limites. O inventário não foi atualizado.'],['Solução.','Inventário vivo: mudança de capacidade (nova ferramenta, novo dado, nova decisão) dispara reclassificação. A pré-aprovação de limite passa a exigir avaliação de impacto, teste por grupo e revisão das negativas. Sinal: ferramenta nova sem revisão de classe no pipeline de deploy.','mid']]},
  {q:'Case 2 · “Não guardamos gênero, então não há viés”',partes:[['Cenário.','Um sistema fictício de priorização de atendimento não guardava atributo de grupo. Reclamações sugeriam tratamento desigual, mas ninguém conseguia medir.'],['Solução.','Coleta voluntária e informada do atributo para auditoria, guardada separada do modelo, com acesso restrito. O relatório por grupo mostrou diferença vinda de um proxy (bairro). Trade-off explícito: mais um dado sensível sob guarda para poder medir.','mid']]},
  {q:'Case 3 · A troca silenciosa',partes:[['Cenário.','Um classificador de documentos fictício chamava o modelo por alias. Uma versão nova mudou o formato da resposta e o comportamento para um tipo de documento. Só se percebeu semanas depois.'],['Solução.','Versão fixada, avaliação de regressão antes de migrar, registro com versão exata e alerta por fatia. O plano de incidente incluiu a consulta que lista decisões por versão e período.','mid']]},
  {q:'Case 4 · A revisão que nunca discordava',partes:[['Cenário.','Uma operação fictícia de análise de sinistros tinha revisor em todas as negativas. Taxa de reversão: zero em seis meses. O revisor tinha 20 segundos por caso e via só “IA recomenda negar”.'],['Solução.','Tela com evidência (documento, regra, motivo), meta de tempo realista, amostra de auditoria das confirmações e métrica de reversão por revisor. Capacidade da fila dimensionada antes de exigir revisão total.','mid']]}]}]},
 {tipo:'tabela',titulo:'Resumo dos controles',head:['Controle','Protege contra','Custo','Sinal em produção'],rows:[
  ['Inventário + classe','IA sombra, classe de conveniência','Manutenção do cadastro e critério','Usos sem dono; capacidade nova sem reclassificação'],
  ['Avaliação de impacto','Lançar o que já falha no teste','Tempo antes do lançamento; dataset por grupo','Mudança de modelo/prompt/dados sem reavaliação'],
  ['Minimização + contrato','Exposição de dados e proxies','Engenharia de extração; negociação','Campos pessoais enviados; retenção no fornecedor'],
  ['Monitor por grupo','Viés e deriva em produção','Guarda do atributo; amostra mínima','Δ e razão por grupo com n'],
  ['Revisão com evidência','Decisão adversa errada','Fila, treino, tempo por caso','Taxa de reversão; tempo por caso'],
  ['Aviso ao afetado','Decisão opaca, sem recurso','Texto, canal e atendimento','Contestações por motivo'],
  ['Registro com versão','Não saber quem decidiu o quê','Armazenamento e retenção','% de decisões com versão exata'],
  ['Plano + desligamento','Dano continuado após alerta','Fallback com capacidade; ensaio','Tempo do alerta ao desligamento']]}],
mapa:[
 {tipo:'lista',titulo:'Glossário',itens:['<b>Inventário de IA</b>: cadastro de usos de IA com finalidade, dono, dados, fornecedor, versão e classe.','<b>Classe de risco</b>: nível de impacto possível sobre pessoas; define os controles exigidos.','<b>Avaliação de impacto</b>: análise antes do lançamento (e a cada mudança) de finalidade, afetados, dados, erros por grupo, supervisão e desligamento.','<b>Taxa de seleção</b>: selecionados do grupo ÷ candidatos do grupo.','<b>Ponto percentual (p.p.)</b>: diferença absoluta entre duas porcentagens.','<b>Proxy</b>: variável aparentemente neutra que carrega informação de grupo.','<b>Minimização</b>: tratar só os dados necessários à finalidade.','<b>Base legal</b>: hipótese que autoriza o tratamento de dados pessoais segundo a lei.','<b>Humano no circuito</b>: pessoa que decide ou revisa com evidência e autoridade.','<b>Alias de modelo</b>: nome que aponta para a versão mais recente e muda sem aviso no seu código.','<b>Kill switch</b>: flag que desliga a IA sem deploy, com fallback.']},
 {tipo:'tabela',titulo:'Mapa: controle × habilidade do tutor',head:['Habilidade','Controles no palco'],rows:[
  ['Inventário','Inventário (classe)'],['Dados','Dados enviados, Contrato com fornecedor'],['Viés','Dados enviados, Prompt, Monitor'],['Humano','Revisão humana, Aviso'],['Registro','Registro, Versão do modelo'],['Incidente','Plano de incidente, Registro']]},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm">Lei 13.709/2018 (LGPD), texto no Planalto</a>','<a href="https://www.gov.br/anpd/">ANPD · Autoridade Nacional de Proteção de Dados</a>','<a href="https://www.nist.gov/itl/ai-risk-management-framework">NIST · AI Risk Management Framework</a>','<a href="https://eur-lex.europa.eu/eli/reg/2024/1689/oj">EUR-Lex · Regulamento (UE) 2024/1689 (AI Act)</a>','Mitchell et al., “Model Cards for Model Reporting” (documentação de modelos)','Gebru et al., “Datasheets for Datasets” (documentação de dados)']}]
};
})();
