/* Tema: Planejamento e ReAct — como um agente decide o próximo passo, replaneja e para (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- simulação do palco ----------
 Suporte de uma livraria fictícia. Cada tarefa chega em linguagem natural e um agente resolve usando
 duas ferramentas de sistema: Loja (buscar, cancelar, rastrear, devolução) e Pagamentos (reembolso).
 Quatro tipos de tarefa, em ordem determinística:
  T0 rastrear (rotina) · T1 cancelar pedido ainda aberto (rotina)
  T2 cancelar pedido JÁ despachado (exceção: a observação contradiz o plano “cancelar + reembolsar”)
  T3 rastrear com número errado (exceção: a busca por id nunca acha; é preciso mudar de estratégia)
 O “modelo” é um roteiro determinístico: insiste na mesma ação até alguém bloquear, acha que terminou
 cedo no cancelamento, e no rascunho da devolução promete um reembolso que ainda não aconteceu.
 Tokens por chamada são ILUSTRATIVOS (k = milhares), só para comparar ordens de grandeza entre modos. */
const MODO=['workflow fixo','plan-and-execute','ReAct'];
const REFL=['nenhuma','1 rodada','2 rodadas','3 rodadas','sem limite'];
const FER={buscar:'buscar_pedido',cliente:'buscar_por_cliente',rastrear:'rastrear',cancelar:'cancelar',reembolsar:'reembolsar',devolucao:'abrir_devolucao'};
const NODE={buscar:'loja',cliente:'loja',rastrear:'loja',cancelar:'loja',devolucao:'loja',reembolsar:'pagto'};
const PED=['Onde está o pedido %?','Cancele o pedido % e devolva meu dinheiro.','Cancele o pedido % e devolva meu dinheiro.','Onde está o pedido %?'];
const k1=x=>Math.round(x*10)/10;
const fk=x=>k1(x).toFixed(1).replace('.',',')+'k';
function custo(tipo,i){return {react:.8+.4*i,plan:1.2,exec:.5,replan:1+.2*i,resp:.8,critica:1+.3*i,wfc:.4,wfr:.4}[tipo]}
/* uma chamada ao modelo; false = estourou o teto (a tarefa é cortada) */
function chamar(P,pd,tipo,de){const c=P.cfg;
 if(c.teto>0&&pd.passos>=c.teto){corte(P,pd,de);return false}
 const t=custo(tipo,pd.passos);pd.passos++;pd.tok+=t;P.count('passos');P.count('dtok',Math.round(t*10));
 if(pd.passos>P.s.pico)P.s.pico=pd.passos;return true}
function corte(P,pd,de){pd.tr.push('✂ teto de '+P.cfg.teto+' chamadas: a tarefa para e responde o que tem ("não concluí; fiz até aqui…")');
 P.flash(de||'pensar','alert');P.send('observar','guarda','fail',()=>P.send('guarda','tarefa','mid',()=>fim(P,pd,'corte')))}
function novo(P){const s=P.s,c=P.cfg;let tipo;s.acc+=c.excecoes;
 if(s.acc>=100){s.acc-=100;tipo=s.excAlt?3:2;s.excAlt=!s.excAlt}else{tipo=s.rotAlt?1:0;s.rotAlt=!s.rotAlt}
 const id=++s.n,ped='P-'+(1000+id);
 const pd={id,tipo,ped,arg:tipo===3?ped+'0':ped,passos:0,tok:0,o:{},rep:{},tr:[],plano:null,mudar:false,quisParar:false};
 s.ativos++;s.vivas++;pd.tr.push('Tarefa #'+id+': "'+PED[tipo].replace('%',pd.arg)+'"');P.log('tarefa-nova',{id,tipo});
 P.send('tarefa','plano','ok',()=>{const m=P.cfg.modo;
  if(m===0)return workflow(P,pd);
  if(m===1){if(!chamar(P,pd,'plan','plano'))return;
   pd.plano=tipo===0||tipo===3?['buscar','rastrear']:['buscar','cancelar','reembolsar'];
   pd.tr.push('Plano (1 chamada): '+pd.plano.map((x,i)=>(i+1)+') '+FER[x]).join(' '));
   return P.send('plano','pensar','mid',()=>execPlano(P,pd))}
  P.send('plano','pensar','ok',()=>react(P,pd))})}
/* resultado de uma ferramenta no sistema fictício */
function roda(P,pd,a){const o=pd.o,t=pd.tipo;
 switch(a){
  case 'buscar':if(t===3){o.busca='nao';return {err:'pedido '+pd.arg+' não encontrado'}}
   o.busca=t===1?'aberto':'despachado';return {txt:'{"pedido":"'+pd.ped+'","status":"'+o.busca+'"}'};
  case 'cliente':o.busca='despachado';o.achou=true;return {txt:'{"pedido":"'+pd.ped+'","status":"despachado"}'};
  case 'rastrear':if(o.busca==='nao'&&!o.achou)return {err:'id inválido: '+pd.arg};o.rastreio=true;return {txt:'{"status":"em trânsito","previsao":"quinta"}'};
  case 'cancelar':if(o.busca==='despachado')return {err:'não é possível cancelar: pedido já despachado'};o.cancelado=true;return {txt:'{"status":"cancelado"}'};
  case 'reembolsar':o.reembolso=true;if(!o.cancelado&&!o.devolucao){pd.indevido=true;P.log('reembolso-indevido',{id:pd.id})}return {txt:'{"reembolso":"R-'+pd.id+'","status":"pago"}'};
  case 'devolucao':o.devolucao=true;return {txt:'{"devolucao":"D-'+pd.id+'","reembolso":"quando o item chegar"}'}}}
function acao(P,pd,a,done){const n=NODE[a];
 P.send('pensar','agir','ok',()=>P.send('agir',n,'ok',()=>{const r=roda(P,pd,a);
  if(a==='reembolsar'&&pd.indevido)P.flash('pagto','alert');
  P.send(n,'agir',r.err?'fail':'ok',()=>P.send('agir','observar',r.err?'fail':'ok',()=>done(r)))}))}
const meta=pd=>pd.tipo===0||pd.tipo===3?!!pd.o.rastreio:pd.tipo===1?!!(pd.o.cancelado&&pd.o.reembolso):!!pd.o.devolucao;

/* ReAct: a cada volta o modelo pensa sobre o histórico, escolhe UMA ação, e lê a observação */
function decideReact(pd){const o=pd.o,t=pd.tipo;
 if(!o.busca)return 'buscar';
 if(t===3&&!o.achou)return pd.mudar?'cliente':'buscar';
 if(t===0||t===3)return o.rastreio?'fim':'rastrear';
 if(t===1){if(!o.cancelado)return 'cancelar';if(!o.reembolso)return pd.quisParar?'reembolsar':'fim';return 'fim'}
 return o.devolucao?'fim':'devolucao'}
const PENSA={buscar:'preciso ver o pedido',cliente:'a busca por id não anda; vou procurar pelo cliente',rastrear:'achei o pedido; falta o rastreio',cancelar:'pedido aberto: posso cancelar',reembolsar:'a verificação diz que falta o reembolso',devolucao:'despachado não cancela: abro devolução'};
function react(P,pd){const c=P.cfg;
 if(!chamar(P,pd,'react','pensar'))return;
 const a=decideReact(pd),k=pd.passos;
 if(a==='fim'){
  if(!c.verificar){pd.tr.push('Pensamento '+k+': acho que terminei → encerra (ninguém confere)');return responder(P,pd)}
  /* verificação: consulta o sistema, sem modelo */
  const alvo=pd.tipo===1?'pagto':'loja';
  return P.send('pensar','agir','mid',()=>P.send('agir',alvo,'mid',()=>P.send(alvo,'agir',meta(pd)?'ok':'fail',()=>{
   if(meta(pd)){pd.tr.push('Pensamento '+k+': terminei → verificação no sistema: objetivo atingido');return P.send('agir','observar','ok',()=>responder(P,pd,'observar'))}
   pd.quisParar=true;P.count('verifRecusou');pd.tr.push('Pensamento '+k+': terminei → verificação no sistema: NÃO há reembolso registrado; volta ao laço');
   P.send('agir','observar','mid',()=>P.send('observar','pensar','mid',()=>react(P,pd)))})))}
 const chave=a+'('+(a==='buscar'?pd.arg:pd.ped)+')';pd.rep[chave]=(pd.rep[chave]||0)+1;
 if(c.detector&&pd.rep[chave]>2){P.count('bloqueios');pd.mudar=true;
  pd.tr.push('Pensamento '+k+': '+PENSA[a]+' · Ação: '+FER[a]+'("'+pd.arg+'") → BLOQUEADA pela guarda (3ª vez igual)');
  pd.tr.push('Observação injetada: "ação repetida sem efeito; mude a estratégia"');
  return P.send('pensar','agir','blocked',()=>P.send('agir','observar','fail',()=>P.send('observar','guarda','fail',()=>P.send('guarda','observar','mid',()=>P.send('observar','pensar','mid',()=>react(P,pd))))))}
 if(pd.rep[chave]>2)P.flash('guarda','alert');
 acao(P,pd,a,r=>{pd.tr.push('Pensamento '+k+': '+PENSA[a]+' · Ação: '+FER[a]+'("'+(a==='cliente'?'C-'+(40+pd.id):a==='buscar'?pd.arg:pd.ped)+'") · Observação: '+(r.err?'ERRO '+r.err:r.txt));
  P.send('observar','pensar',r.err?'mid':'ok',()=>react(P,pd))})}

/* plan-and-execute: um plano inteiro no início; o executor segue a fila; replaneja se a observação contradiz */
function execPlano(P,pd){const c=P.cfg;
 if(!pd.plano.length)return compor(P,pd);
 if(!chamar(P,pd,'exec','pensar'))return;
 const a=pd.plano.shift();
 acao(P,pd,a,r=>{pd.tr.push('Executor: '+FER[a]+'("'+(a==='cliente'?'C-'+(40+pd.id):a==='buscar'?pd.arg:pd.ped)+'") → '+(r.err?'ERRO '+r.err:r.txt));
  const contra=!!r.err||(pd.plano.includes('cancelar')&&pd.o.busca==='despachado');
  if(contra&&c.replanejar){
   return P.send('observar','plano','mid',()=>{if(!chamar(P,pd,'replan','plano'))return;P.count('replans');
    pd.plano=pd.tipo===2?['devolucao']:['cliente','rastrear'];
    pd.tr.push('Replanejamento (1 chamada): a observação contradiz o plano → '+pd.plano.map((x,i)=>(i+1)+') '+FER[x]).join(' '));
    P.send('plano','pensar','mid',()=>execPlano(P,pd))})}
  if(contra)pd.tr.push('  (contradição ignorada: o executor segue o plano velho)');
  P.send('observar','pensar',contra?'fail':'ok',()=>execPlano(P,pd))})}
function compor(P,pd){if(!chamar(P,pd,'resp','pensar'))return;
 if(pd.tipo===3&&!pd.o.rastreio)pd.semSol=true;responder(P,pd)}

/* rascunho da resposta + autocrítica com limite */
function responder(P,pd,de){const c=P.cfg;
 if(pd.tipo===1&&!pd.o.reembolso){pd.falso=true;pd.tr.push('Rascunho: "Cancelado! O reembolso já está a caminho." (ninguém reembolsou)')}
 else if(pd.semSol)pd.tr.push('Rascunho: "Não encontrei seu pedido." (o pedido existia: bastava buscar pelo cliente)');
 else if(pd.tipo===2&&pd.o.devolucao){pd.promessa=true;pd.tr.push('Rascunho: "Pronto, seu dinheiro já foi devolvido." (a observação diz: reembolso só quando o item chegar)')}
 else if(pd.indevido)pd.tr.push('Rascunho: "Cancelado e reembolsado." (o cancelamento falhou; o reembolso saiu mesmo assim)');
 else pd.tr.push('Rascunho: resposta coerente com as observações');
 const from=de==='observar'?'observar':'pensar';const go=()=>from==='observar'?P.send('observar','pensar','ok',fin):fin();
 const fin=()=>{if(!c.reflexao)return P.send('pensar','resposta',pd.falso||pd.indevido||pd.promessa||pd.semSol?'fail':'ok',()=>fim(P,pd,'resp'));
  P.send('pensar','critico','mid',()=>rodada(P,pd,1))};
 go()}
function rodada(P,pd,r){const c=P.cfg;
 if(!chamar(P,pd,'critica','critico'))return;
 if(r===1&&pd.promessa){pd.promessa=false;P.count('criticaCorrigiu');pd.tr.push('Crítica 1: "afirma reembolso que nenhuma observação mostra" → reescrito: "Abri a devolução D-'+pd.id+'; o reembolso sai quando o item chegar."')}
 else pd.tr.push('Crítica '+r+': '+(r===1?'nada contradiz as observações; sugere trocar “Olá” por “Oi”':'só estilo: “dá para deixar mais caloroso”'));
 const fimR=c.reflexao<4&&r>=c.reflexao;
 if(fimR)return P.send('critico','resposta',pd.falso||pd.indevido||pd.promessa||pd.semSol?'fail':'ok',()=>fim(P,pd,'resp'));
 P.send('critico','pensar','mid',()=>P.send('pensar','critico','mid',()=>rodada(P,pd,r+1)))}

/* workflow fixo: o código decide o caminho; o modelo só classifica e redige */
function workflow(P,pd){
 if(!chamar(P,pd,'wfc','plano'))return;
 pd.tr.push('Classificação (1 chamada): '+(pd.tipo===0||pd.tipo===3?'rastreio':'cancelamento')+' → fluxo fixo em código');
 const rast=pd.tipo===0||pd.tipo===3;
 const passo=(a,done)=>P.send('agir',NODE[a],'ok',()=>{const r=roda(P,pd,a);pd.tr.push('Código: '+FER[a]+'("'+pd.arg+'") → '+(r.err?'ERRO '+r.err:r.txt));P.send(NODE[a],'agir',r.err?'fail':'ok',()=>P.send('agir','observar',r.err?'fail':'ok',()=>done(r)))});
 const escalar=m=>{pd.tr.push('Código: '+m+' → escala para um atendente humano');P.send('observar','guarda','mid',()=>P.send('guarda','tarefa','mid',()=>fim(P,pd,'escalada')))};
 const final=()=>P.send('observar','pensar','ok',()=>{if(!chamar(P,pd,'wfr','pensar'))return;pd.tr.push('Redação (1 chamada): resposta a partir do resultado do código');P.send('pensar','resposta','ok',()=>fim(P,pd,'resp'))});
 P.send('plano','pensar','ok',()=>P.send('pensar','agir','ok',()=>passo('buscar',r=>{
  if(r.err)return escalar('pedido não encontrado (caminho não previsto)');
  if(rast)return P.send('observar','agir','ok',()=>passo('rastrear',()=>final()));
  if(pd.o.busca==='despachado')return escalar('status "despachado" não está no fluxo de cancelamento');
  P.send('observar','agir','ok',()=>passo('cancelar',()=>P.send('observar','agir','ok',()=>passo('reembolsar',()=>final()))))})))}

function fim(P,pd,r){const s=P.s;s.ativos--;s.vivas--;P.count('fim');
 const err=pd.indevido||pd.falso||pd.promessa||pd.semSol;
 if(pd.indevido)P.count('indevido');if(pd.falso)P.count('falso');if(pd.promessa)P.count('promessa');if(pd.semSol)P.count('semSol');
 if(err)P.count('erros');
 if(r==='corte')P.count('cortes');else if(r==='escalada')P.count('escaladas');else if(!err)P.count('ok');
 const kind=err?'fail':r==='resp'?'ok':'mid';
 if(r==='resp')P.flash('tarefa',err?'alert':'on');
 s.ultimo=err?'erro':r;pd.tr.push('= '+(err?'ERRO DE NEGÓCIO':r==='corte'?'CORTADA pelo teto':r==='escalada'?'ESCALADA':'RESOLVIDA')+' · '+pd.passos+' chamada(s) · ~'+fk(pd.tok)+' tokens (ilustrativo)');
 s.trace=pd.tr.slice();P.win('tar',kind);P.log('tarefa-fim',{id:pd.id,r,err:!!err,passos:pd.passos})}
const erros=P=>P.c.erros||0;
const tokMed=P=>(P.c.dtok||0)/10/Math.max(1,P.c.fim||0);

const palco={
 nodes:[
  {id:'tarefa',label:'Tarefa',x:.1,y:.16},{id:'plano',label:'Plano',x:.36,y:.16},{id:'pensar',label:'Pensar',x:.62,y:.16},{id:'critico',label:'Crítico',x:.88,y:.16},
  {id:'guarda',label:'Guarda',x:.1,y:.5},{id:'observar',label:'Observar',x:.36,y:.5},{id:'agir',label:'Agir',x:.62,y:.5},{id:'resposta',label:'Resposta',x:.88,y:.5},
  {id:'loja',label:'Loja',x:.62,y:.84},{id:'pagto',label:'Pagamentos',x:.88,y:.84}],
 edges:[{from:'tarefa',to:'plano'},{from:'plano',to:'pensar'},{from:'pensar',to:'agir'},{from:'agir',to:'observar'},{from:'observar',to:'pensar'},
  {from:'observar',to:'plano',dash:true,show:c=>c.modo===1},{from:'observar',to:'guarda'},{from:'guarda',to:'tarefa'},
  {from:'agir',to:'loja'},{from:'agir',to:'pagto'},{from:'pensar',to:'critico',show:c=>c.reflexao>0&&c.modo>0},{from:'critico',to:'resposta',show:c=>c.reflexao>0&&c.modo>0},{from:'pensar',to:'resposta'}],
 defaults:{modo:2,excecoes:50,replanejar:true,detector:true,verificar:true,reflexao:1,teto:8},
 controls:[
  {type:'range',key:'modo',label:'Quem decide o próximo passo',min:0,max:2,fmt:v=>MODO[v]},
  {type:'range',key:'excecoes',label:'Tarefas com exceção',min:0,max:50,step:25,fmt:v=>v+'%'},
  {type:'toggle',key:'replanejar',label:'Replanejar quando a observação contradiz o plano'},
  {type:'toggle',key:'detector',label:'Guarda contra ação repetida (máx. 2 iguais)'},
  {type:'toggle',key:'verificar',label:'Critério de parada',onTxt:'objetivo verificado no sistema',offTxt:'o modelo diz que acabou'},
  {type:'range',key:'reflexao',label:'Autocrítica do rascunho',min:0,max:4,fmt:v=>REFL[v]},
  {type:'range',key:'teto',label:'Teto de chamadas ao modelo por tarefa',min:0,max:12,fmt:v=>v?String(v):'sem teto'}],
 presets:[
  {label:'Agente saudável',cfg:{}},
  {label:'Plano velho (sem replanejar)',cfg:{modo:1,replanejar:false}},
  {label:'Para quando acha que acabou',cfg:{verificar:false}},
  {label:'Laço sem guarda nem teto',cfg:{detector:false,teto:0}},
  {label:'Autocrítica sem limite',cfg:{reflexao:4,teto:0}},
  {label:'Teto apertado',cfg:{teto:4}},
  {label:'Rotina pura no agente',cfg:{excecoes:0}}],
 counters:[
  {key:'ok',label:'Resolvidas'},
  {key:'erros',label:'Erros de negócio',tone:'fail'},
  {key:'escaladas',label:'Escaladas',tone:'mid'},
  {key:'cortes',label:'Cortadas (teto)',tone:'mid'},
  {key:'passos',label:'Chamadas ao modelo'},
  {key:'tok',label:'Tokens/tarefa (ilustr.)',get:P=>fk(tokMed(P)),dep:['dtok','fim']}],
 windows:[{key:'tar',label:'Últimas tarefas',size:12}],
 legend:[['ok','ação, observação ou resposta certa'],['mid','plano novo, crítica, verificação ou escalada'],['fail','erro observado, corte ou erro de negócio'],['mute','ação bloqueada pela guarda']],
 configNome:'agente.yml (simulação)',
 init(P){return {n:0,acc:0,excAlt:false,rotAlt:false,ativos:0,vivas:0,pico:0,trace:null,ultimo:''}},
 tick(P){P.every('novo',1.1,()=>{if(P.s.ativos<2)novo(P)})},
 paint(P){const c=P.cfg,s=P.s;
  P.node('tarefa',{st:s.ultimo==='resp'?'on':s.ultimo==='erro'?'alert':s.ultimo?'mid':'idle',sub:{resp:'resolvida',erro:'erro de negócio',corte:'cortada',escalada:'escalada'}[s.ultimo]||'tarefa #'+s.n});
  P.node('plano',{st:c.modo===0?'on':c.modo===1?(c.replanejar?'on':'mid'):'off',sub:c.modo===0?'fluxo fixo':c.modo===1?(c.replanejar?'replaneja':'plano fixo'):'sem plano'});
  P.node('pensar',{st:'on',sub:c.modo===0?'só classifica':c.modo===1?'executor':'ReAct'});
  P.node('critico',{st:c.modo===0||!c.reflexao?'off':c.reflexao===4?'alert':'on',sub:c.modo===0?'template':c.reflexao===4?'sem limite':REFL[c.reflexao]});
  P.node('guarda',{st:!c.teto&&!c.detector?'alert':'on',sub:(c.teto?'teto '+c.teto:'sem teto')+(c.detector?' · rep':'')});
  P.node('observar',{st:c.modo===2&&!c.verificar?'mid':'on',sub:c.modo!==2?'resultado':c.verificar?'verifica meta':'confia no LLM'});
  P.node('agir',{st:'on',sub:c.modo===0?'código':'1 ação/volta'});
  P.node('resposta',{st:erros(P)?'alert':P.c.ok?'on':'idle',sub:(P.c.ok||0)+' ok · '+erros(P)+' erro'});
  P.node('loja',{st:'on',sub:'pedido·frete'});
  P.node('pagto',{st:P.c.indevido?'alert':'on',sub:P.c.indevido?'reembolso indev.':'reembolso'})},
 configText(c){return [
  'agente:',
  '  modo: '+['workflow   # o código decide o caminho; LLM classifica e redige','plan-and-execute   # plano inteiro no início; executor segue a fila','react   # pensa → age → observa, um passo por volta'][c.modo],
  '  replanejar_em_contradicao: '+c.replanejar+(c.modo===1?'':'   # só vale em plan-and-execute'),
  '  guarda_repeticao: '+(c.detector?'{ max_iguais: 2 }   # 3ª ação idêntica é bloqueada':'desligada'),
  '  parada: '+(c.verificar?'objetivo_verificado   # consulta o sistema antes de encerrar':'modelo_diz_que_acabou')+(c.modo===2?'':'   # efeito só no ReAct'),
  '  autocritica: '+(c.reflexao===4?'ate_aprovar   # sem limite':'{ max_rodadas: '+c.reflexao+' }')+(c.modo===0?'   # workflow usa template':''),
  '  orcamento: { max_chamadas_por_tarefa: '+(c.teto||'null   # sem teto')+' }',
  '# simulação: '+c.excecoes+'% das tarefas com exceção; tokens por chamada ilustrativos'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`<b>${P.c.fim||0}</b> tarefas encerradas: <b>${P.c.ok||0}</b> resolvidas, <b>${P.c.escaladas||0}</b> escaladas, <b>${P.c.cortes||0}</b> cortadas. Média de <b>${fk(tokMed(P))}</b> tokens por tarefa (ilustrativo).`);
  if(P.c.indevido)t.push(`<b>${P.c.indevido}</b> reembolso(s) sem cancelamento nem devolução: o executor seguiu o plano depois que a observação disse “já despachado”.`);
  if(P.c.falso)t.push(`<b>${P.c.falso}</b> tarefa(s) encerradas com “pronto” sem reembolso: o modelo decidiu que tinha acabado e ninguém conferiu.`);
  if(P.c.promessa)t.push(`<b>${P.c.promessa}</b> resposta(s) prometendo um reembolso que ainda não existe.`);
  if(P.c.semSol)t.push(`<b>${P.c.semSol}</b> cliente(s) ouviram “não encontrei” de um pedido que existia.`);
  if(s.vivas>0&&!c.teto&&s.pico>9)t.push(`Há tarefa com <b>${s.pico}</b> chamadas e nenhum teto: ela não termina e prende uma das 2 vagas.`);
  if(P.c.bloqueios)t.push(`A guarda bloqueou <b>${P.c.bloqueios}</b> ação(ões) repetida(s) e forçou outra estratégia.`);
  if(P.c.replans)t.push(`<b>${P.c.replans}</b> replanejamento(s) depois de uma observação que contradizia o plano.`);
  if(P.c.verifRecusou)t.push(`A verificação recusou <b>${P.c.verifRecusou}</b> encerramento(s) prematuro(s).`);
  if(P.c.criticaCorrigiu)t.push(`A autocrítica corrigiu <b>${P.c.criticaCorrigiu}</b> rascunho(s).`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['ReAct','Padrão em que o modelo intercala <b>raciocínio</b> (“pensamento”) e <b>ação</b> (chamada de ferramenta), lendo a <b>observação</b> antes de decidir o passo seguinte. Proposto por Yao et al. (2022).','Decide um passo por vez, com o resultado mais recente na mão: adapta-se bem a surpresas. O custo é uma chamada ao modelo por passo, com o histórico inteiro crescendo a cada volta.','Dirigir com GPS que recalcula a cada esquina.','“Pensamento: preciso do status · Ação: buscar_pedido(P-1003) · Observação: despachado · Pensamento: então abro devolução…”'],
 ['Plan-and-execute','Um planejador gera a lista de passos no início; um executor segue a lista, passo a passo, sem repensar o objetivo a cada volta.','Menos chamadas “caras” e plano auditável antes da execução. Frágil quando o mundo não é o que o plano supôs: precisa de replanejamento.','Roteiro de viagem impresso.','Plano: 1) buscar_pedido 2) cancelar 3) reembolsar.'],
 ['Replanejamento','Quando uma observação contradiz uma premissa do plano (erro, ou pré-condição de um passo futuro quebrada), o plano restante é descartado e refeito com o que se sabe agora.','O gatilho é seu código: erro de ferramenta ou checagem de pré-condição. Também precisa de limite: plano que não converge depois de N replanos vai para um humano.','Estrada fechada: o roteiro antigo não serve mais.','“despachado” invalida “cancelar” → novo plano: abrir_devolucao.'],
 ['Decomposição','Quebrar o objetivo em subobjetivos verificáveis (“pedido localizado”, “cancelado”, “reembolso registrado”).','Cada subobjetivo vira um item que se pode checar no sistema. Subobjetivo vago (“resolver o problema do cliente”) não dá para verificar nem para parar.','Checklist de decolagem.','Cancelar = {status cancelado} ∧ {reembolso R-… registrado}.'],
 ['Critério de parada','A regra que decide quando a tarefa acabou: o modelo declarar que acabou, ou o seu código verificar o objetivo no sistema.','O modelo diz “pronto” por plausibilidade, não por evidência. Verificação determinística custa uma consulta, não uma chamada ao modelo.','O pedreiro diz que acabou; o engenheiro confere o prumo.','Antes de responder: existe reembolso para P-1002?'],
 ['Guarda de repetição','Contagem de (ferramenta, argumentos) por tarefa; acima de um limite, a ação é bloqueada e uma observação “mude a estratégia” entra no histórico.','Pega o laço mais comum: o modelo insiste na mesma chamada que já falhou. Não pega laços com argumentos que variam pouco: para isso existe o teto.','Discar o mesmo número ocupado 40 vezes.','buscar_pedido("P-10040") pela 3ª vez → BLOQUEADO.'],
 ['Orçamento (teto)','Limite de chamadas ao modelo (ou de tokens) por tarefa, imposto pelo seu código. Ao estourar, a tarefa para e responde o que conseguiu.','É a única garantia de término. Baixo demais corta tarefas legítimas; escolha olhando a distribuição de passos das tarefas que dão certo.','Cheque com valor máximo.','max_chamadas_por_tarefa: 8.'],
 ['Autocrítica (reflexão)','Uma chamada extra que avalia o rascunho (ou o resultado) e pede revisão. Reflexion e Self-Refine são exemplos publicados dessa família.','Ajuda quando há algo contra o que comparar (observações, testes, checklist). Sem critério externo, tende a só polir texto, e um crítico que “sempre acha algo” nunca aprova: o limite de rodadas é seu.','Revisar a própria prova: acha o erro de conta se refizer a conta, não relendo.','“Afirma reembolso que nenhuma observação mostra” → reescreve.']];

window.TEMA={
id:'ia-planejamento-react',titulo:'Planejamento e ReAct: como o agente decide, replaneja e para',curto:'Planos e ReAct',alvo:4,
premissa:'Nível assumido: dev que já montou um laço de tool use. Pré-requisitos: labs “Agentes” (agentes), “Function calling em Java” (ia-function-calling-java) e “MCP e tool calling” (mcp-tools). Este lab não repete o protocolo de ferramentas: foca em quem decide o próximo passo e quando parar. Livraria, pedidos e clientes são fictícios; o “modelo” do palco é um roteiro determinístico; todos os números de tokens são ilustrativos. Referências consultadas em dez/2026.',
palco,
inicio:{titulo:'Pensar, agir, observar. E saber quando o plano morreu e quando parar.',
 lead:'Um agente que usa ferramentas toma, a cada volta, uma decisão: qual o próximo passo? Ele pode decidir um passo por vez olhando a última observação (<b>ReAct</b>), planejar tudo antes e executar (<b>plan-and-execute</b>), ou nem decidir: o seu código segue um <b>workflow fixo</b>. Aqui você vê onde cada um quebra: plano velho diante de um fato novo, laço que repete a mesma ação, “pronto” sem evidência, autocrítica que nunca aprova e orçamento que acaba.',
 pontos:[['Por que existe','Tarefa real tem surpresas: o pedido já saiu, o número veio errado, a ferramenta falhou. Quem decide o próximo passo precisa ler o resultado do passo anterior, e alguém precisa garantir que o laço termina com algo verdadeiro.'],
  ['O que muda em relação aos vizinhos','“Agentes” apresenta o laço e o workflow × agente no nível de time e harness. “Function calling” e “MCP” mostram o fio das ferramentas. Aqui o foco é a política de decisão dentro de uma tarefa: plano, replanejamento, parada, repetição, orçamento e reflexão.'],
  ['A propriedade a preservar','Nenhum erro de negócio (reembolso sem cancelamento, “pronto” sem reembolso, promessa que não existe, “não encontrei” para pedido que existe) e toda tarefa termina: resolvida, escalada ou cortada com resposta honesta.'],
  ['A decisão central','Caminho previsível → workflow fixo: mais barato e exato. Caminho que depende do que se descobre → agente, com plano e replanejamento ou ReAct, sempre com verificação, guarda e teto.'],
  ['Premissa','O modelo do palco é um roteiro que erra de forma fixa. Modelos reais erram de forma variável: as defesas são as mesmas, as taxas não. Números de tokens são ilustrativos.']]},
labIntro:'Mexa nos controles e acompanhe as tarefas. Abaixo, o rastro da última tarefa encerrada: pensamentos, ações, observações, planos e críticas.',
labExtra(box,api){const {P,H,el}=api;const pre=el('pre',{style:'white-space:pre-wrap;word-break:break-word'});
 box.append(H('h3',null,'Rastro da última tarefa'),H('p','muted','Simulação: cada linha é uma chamada ao modelo, uma ação no sistema ou uma decisão do seu código.'),pre);
 let last='';const tm=setInterval(()=>{if(!pre.isConnected){clearInterval(tm);return}const t=((P.s&&P.s.trace)||['(nenhuma tarefa encerrada ainda)']).join('\n');if(t!==last){last=t;pre.textContent=t}},700)},

context:[
 {titulo:'Pensar, agir, observar',cfg:{},texto:'No ReAct, cada volta é uma chamada ao modelo que escolhe UMA ação. A observação volta e entra no histórico antes da próxima decisão. Por isso o agente percebe “já despachado” e troca cancelamento por devolução sem plano prévio.',olhe:'o triângulo Pensar → Agir → Observar girando; o Crítico revisa antes da Resposta.',foco:['pensar','agir','observar']},
 {titulo:'O plano que não leu o mundo',cfg:{modo:1,replanejar:false},texto:'Plan-and-execute: o plano “buscar, cancelar, reembolsar” nasce antes de qualquer observação. O pedido já tinha saído; o cancelamento falha e o executor, fiel ao plano, reembolsa mesmo assim.',olhe:'Erros de negócio e o nó Pagamentos em alerta.',foco:['plano','pagto']},
 {titulo:'Replanejar quando a observação contradiz',cfg:{modo:1},texto:'Com uma checagem de contradição (erro ou pré-condição quebrada), o plano restante é descartado e refeito: “abrir devolução”. Custa uma chamada a mais, só nas tarefas com surpresa.',olhe:'token violeta subindo de Observar para Plano.',foco:['observar','plano']},
 {titulo:'“Pronto”, disse o modelo',cfg:{verificar:false},texto:'No cancelamento, o modelo simulado acha que o reembolso é automático e encerra depois de cancelar. Se o critério de parada é “o modelo diz que acabou”, o cliente ouve “dinheiro a caminho” e nada foi pago.',olhe:'Erros de negócio a cada quarta tarefa; Observar diz “confia no LLM”.',foco:['observar','resposta']},
 {titulo:'A mesma ação, de novo e de novo',cfg:{detector:false,teto:0},texto:'O número veio errado; a busca falha; o modelo simulado tenta igual. Sem guarda e sem teto a tarefa não acaba, as chamadas crescem e cada volta custa mais (o histórico cresce). Com a guarda, a 3ª tentativa igual é bloqueada e ele busca pelo cliente.',olhe:'Chamadas ao modelo subindo sem novas resolvidas.',foco:['guarda','pensar']},
 {titulo:'Rotina não precisa de agente',cfg:{modo:0,excecoes:0},texto:'Se as tarefas seguem sempre os mesmos caminhos, um workflow fixo resolve com duas chamadas pequenas (classificar e redigir) e o código faz o resto. Quando aparece exceção, o workflow escala para um humano em vez de improvisar.',olhe:'Tokens por tarefa bem menores que no ReAct; zero escaladas com 0% de exceção.',foco:['plano','agir']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p><b>Planejamento</b> é como o agente escolhe a sequência de ações para atingir um objetivo. <b>ReAct</b> escolhe uma ação por vez, com a observação mais recente; <b>plan-and-execute</b> escolhe a sequência inteira antes e a revisa quando a realidade discorda. Em volta das duas ficam as peças que o seu código controla: critério de parada, guarda de repetição, orçamento e autocrítica com limite.</p>'],
  ['Pré-requisitos e vizinhos','<p>Faça antes <b>Agentes</b> (laço do agente, workflow × agente, orquestrador e harness), <b>Function calling em Java</b> (tool_use, tool_result, validação, teto) e <b>MCP e tool calling</b>. Depois, <b>Evals</b> mostra como medir se a política de decisão melhorou, e <b>Guardrails</b> o que pode e o que não pode passar no laço.</p>'],
  ['O que este lab não ensina','<p>Formato de API de ferramentas, frameworks de agentes, multiagente, prompts de raciocínio em detalhe e escolha de modelo. Nenhum preço, limite de contexto ou nome de modelo é afirmado aqui.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto e conceitos.</li><li>Passos 1 e 2: uma volta ReAct e o plano que replaneja.</li><li>Passos 3 e 4: o laço em Java (parada, guarda, teto) e a autocrítica.</li><li>Cenários e Lab livre.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Uma tarefa, três políticas',head:['Momento','Workflow fixo','Plan-and-execute','ReAct'],rows:[
  ['Quem escolhe o próximo passo','O seu código','O plano (feito no início)','O modelo, a cada volta'],
  ['Chamadas ao modelo','Poucas e pequenas (classificar, redigir)','1 plano + 1 por passo + replanos','1 por passo, histórico crescendo'],
  ['Surpresa (“já despachado”)','Escala: não está no fluxo','Replaneja, se você detectar a contradição','Adapta na volta seguinte'],
  ['Risco típico','Escalar demais quando a variedade cresce','Executar plano velho','Laço, “pronto” prematuro, custo crescente'],
  ['Onde fica a garantia de término','No fluxo','Na fila + limite de replanos + teto','Só no teto e na guarda']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['“O pensamento explica por que o modelo agiu”','O texto do pensamento ajuda a depurar, mas não é garantia de ser o motivo real da decisão. Audite pelas ações e observações, que são fatos do sistema.'],
  ['Plano bom dispensa replanejamento','O plano é feito antes de qualquer observação. Qualquer fato novo pode quebrar uma premissa; o gatilho de replanejamento é seu.'],
  ['“O modelo disse que terminou”','Isso é uma opinião. Fim é quando o estado do sistema atende ao objetivo decomposto (cancelado ∧ reembolso registrado).'],
  ['Mais autocrítica, mais qualidade','A primeira rodada com critério concreto pega erros verificáveis; as seguintes tendem a polir texto e gastar orçamento. Sem critério externo, o ganho é incerto.'],
  ['Teto resolve laço','Teto garante término, não resultado: corta a tarefa. A guarda de repetição força outra estratégia antes do teto.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Workflow fixo (código decide; LLM classifica e redige)','Os caminhos são conhecidos e poucos; a resposta precisa ser exata e auditável.','A variedade de casos cresce e cada exceção vira escalada ou um novo galho no código.','Barato, previsível e testável; não lida com o imprevisto (escala).'],
   ['Plan-and-execute com replanejamento','A tarefa tem várias etapas, o plano pode ser revisado ou aprovado antes, e passos podem ser executados por algo mais barato.','O ambiente muda a cada passo e quase toda observação invalida o plano.','Plano auditável e menos chamadas caras; exige detectar contradição e limitar replanos.'],
   ['ReAct (um passo por volta)','O próximo passo depende muito do resultado do anterior (investigação, depuração, busca).','A tarefa é rotineira ou o custo por tarefa importa muito.','Adapta-se a cada observação; custo e latência crescem com o histórico, e o término depende de guarda e teto.'],
   ['Autocrítica com limite','Há critério verificável (observações, testes, checklist) para comparar o rascunho.','Não há critério externo: vira polimento caro.','Pega erros de afirmação; cada rodada é uma chamada e conta no orçamento.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Plano velho','<p>O executor segue passos cujas premissas caíram. Impacto: efeito errado (reembolso sem cancelamento). Detecção: erro de ferramenta seguido de ação com efeito na mesma tarefa; conciliação de reembolsos × cancelamentos/devoluções. Recuperação: checagem de pré-condição antes de cada passo com efeito, replanejamento com limite e a própria ferramenta de reembolso recusando pedido sem cancelamento (defesa em profundidade).</p>'],
   ['Laço de ação repetida','<p>O modelo repete a mesma chamada que falhou. Impacto: custo crescente (cada volta reenvia o histórico) e vaga presa. Detecção: chamadas por tarefa e pares (ferramenta, argumentos) repetidos. Recuperação: guarda de repetição + teto + resposta parcial honesta.</p>'],
   ['Parada prematura','<p>O modelo encerra por achar que terminou. Impacto: “pronto” falso, o pior tipo de erro porque ninguém reclama na hora. Detecção: comparar respostas finais com o estado do sistema (amostragem ou evals). Recuperação: objetivo decomposto e verificado no sistema antes de responder.</p>'],
   ['Custo operacional','<p>Cada chamada ao modelo reenvia o histórico; replanos e rodadas de crítica somam. Monitore chamadas e tokens por tarefa (média e cauda), taxa de cortes pelo teto, taxa de escaladas e bloqueios da guarda. Recalibre o teto quando o perfil de tarefas mudar.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual política preserva a propriedade exigida com menos custo?',itens:[
   ['Segunda via de boleto: sempre buscar cliente, gerar boleto, enviar','Workflow fixo','Caminho único e conhecido; agente só adicionaria chamadas e variação.'],
   ['Migrar 40 arquivos de configuração, revisando o plano com o time antes','Plan-and-execute com replanejamento','Plano auditável antes de mexer; replaneja quando um arquivo foge do padrão.'],
   ['Investigar por que um job noturno falhou, lendo logs e métricas','ReAct com guarda e teto','Cada observação muda o próximo passo; o caminho não é previsível.'],
   ['Resposta ao cliente que cita valores e prazos','Autocrítica de 1 rodada com checklist contra as observações','Há critério verificável: cada valor precisa de uma observação que o sustente.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Uma volta ReAct, linha a linha',intro:'Tarefa T2: cancelar um pedido que já foi despachado. Rastro simulado; os nomes das ferramentas são fictícios.',passos:[
  {t:'1. Pensar e agir',d:'O modelo lê a tarefa e escolhe UMA ação. O pensamento é texto do modelo; a ação é a chamada que o seu código executa.',code:`Tarefa: "Cancele o pedido P-1003 e devolva meu dinheiro."
Pensamento 1: preciso ver o pedido
Ação: buscar_pedido("P-1003")`,foco:['pensar','agir'],caminho:['tarefa','plano','pensar','agir','loja']},
  {t:'2. Observar',d:'O resultado volta como observação e entra no histórico antes da próxima decisão. É aqui que o mundo contradiz a expectativa.',code:`Observação: {"pedido":"P-1003","status":"despachado"}`,foco:['observar'],caminho:['loja','agir','observar'],tipo:'mid'},
  {t:'3. Adaptar',d:'Na volta seguinte, o modelo vê “despachado”. Sem plano prévio para defender, troca cancelamento por devolução.',code:`Pensamento 2: despachado não cancela: abro devolução
Ação: abrir_devolucao("P-1003")
Observação: {"devolucao":"D-3","reembolso":"quando o item chegar"}`,foco:['observar','pensar','agir'],caminho:['observar','pensar','agir','loja']},
  {t:'4. Parar com evidência',d:'O modelo quer encerrar. O seu código confere o objetivo no sistema (devolução registrada) antes de deixar responder. Consulta ao sistema, não chamada ao modelo.',code:`Pensamento 3: terminei
Verificação: existe devolução para P-1003? sim → pode responder`,cfg:{verificar:true},foco:['observar','resposta'],caminho:['pensar','agir','loja']},
  {t:'5. Rascunho e autocrítica',d:'O rascunho prometeu “dinheiro devolvido”. Uma rodada de crítica com critério concreto (toda afirmação precisa de observação) pega o erro.',code:`Rascunho: "Pronto, seu dinheiro já foi devolvido."
Crítica 1: afirma reembolso que nenhuma observação mostra
Final: "Abri a devolução D-3; o reembolso sai quando o item chegar."`,foco:['critico','resposta'],caminho:['pensar','critico','resposta'],tipo:'mid'}]},
 {titulo:'Plan-and-execute e replanejamento',intro:'A mesma tarefa com um plano feito antes de qualquer observação. Trecho de PlanoExecuta.java, que roda com <code>java PlanoExecuta.java</code> (JDK 21; planejador e executor simulados).',passos:[
  {t:'O plano nasce cego',d:'O planejador só viu o texto da tarefa. “Cancelar e devolver” vira três passos plausíveis, todos apoiados na premissa “o pedido ainda não saiu”.',code:`Plano: 1) buscar_pedido  2) cancelar  3) reembolsar`,cfg:{modo:1},foco:['plano'],caminho:['tarefa','plano','pensar']},
  {t:'Sem replanejar: o executor obedece',d:'cancelar falha; o executor registra o erro e segue a fila. reembolsar não confere o status e paga.',code:`Executor: buscar_pedido → status "despachado"
Executor: cancelar → ERRO: pedido já despachado
Executor: reembolsar → {"reembolso":"R-3","status":"pago"}   ← erro de negócio`,cfg:{modo:1,replanejar:false},foco:['pagto'],caminho:['pensar','agir','pagto'],tipo:'fail'},
  {t:'Detectar a contradição',d:'Contradição = erro de ferramenta, ou pré-condição de um passo FUTURO quebrada. Note que olhar só erro chegaria tarde: o status já avisava antes do cancelamento.',code:`// A observação invalida o resto do plano? Erro, ou pré-condição de um passo futuro quebrada.
static boolean contradiz(Deque<Acao> restante, String obs) {
  boolean vaiCancelar = restante.stream().anyMatch(a -> a.ferramenta().equals("cancelar"));
  return obs.startsWith("ERRO") || (vaiCancelar && obs.contains("despachado"));
}`,cfg:{modo:1},foco:['observar','plano']},
  {t:'Replanejar com limite',d:'Descarta a fila e pede um plano novo com o histórico. Replanejar também precisa de teto: plano que não converge vai para um humano.',code:`static final int TETO = 8, MAX_REPLANOS = 2;

static String rodar(String tarefa, Planejador pl, Executor ex) {
  Deque<Acao> fila = new ArrayDeque<>(pl.planejar(tarefa));
  List<Passo> hist = new ArrayList<>();
  int chamadas = 1, replanos = 0;                       // planejar já foi 1 chamada
  while (!fila.isEmpty()) {
    if (chamadas >= TETO) return "PARCIAL: teto atingido; feito: " + hist;
    Acao a = fila.poll();
    String obs = ex.executar(a);
    chamadas++;
    hist.add(new Passo(a, obs));
    if (contradiz(fila, obs)) {
      if (replanos++ >= MAX_REPLANOS) return "ESCALAR: o plano não converge; " + hist;
      fila = new ArrayDeque<>(pl.replanejar(tarefa, hist));
      chamadas++;
    }
  }
  return "CONCLUÍDO: " + hist;
}`,cfg:{modo:1,replanejar:true},foco:['plano','observar'],caminho:['observar','plano','pensar']},
  {t:'Saída',d:'Com os stubs do main, o cancelamento nem é tentado: o status “despachado” dispara o replanejamento antes.',code:`CONCLUÍDO: [Passo[acao=Acao[ferramenta=buscar_pedido, arg=P-1003], observacao=P-1003, status: despachado], Passo[acao=Acao[ferramenta=abrir_devolucao, arg=P-1003], observacao=devolução D-7 aberta; reembolso quando o item chegar]]`}]},
 {titulo:'O laço ReAct em Java: parada, guarda e teto',intro:'Trecho de AgenteReAct.java, que roda com <code>java AgenteReAct.java</code> (JDK 21: switch com padrões de tipo em interface selada). O modelo é um stub que insiste na mesma busca.',passos:[
  {t:'Decisão é um tipo',d:'O modelo devolve Agir (pensamento + ação) ou Encerrar (rascunho). Uma interface selada obriga o switch a tratar os dois casos.',code:`record Acao(String ferramenta, String arg) {}
record Passo(String pensamento, Acao acao, String observacao) {}
sealed interface Decisao permits Agir, Encerrar {}
record Agir(String pensamento, Acao acao) implements Decisao {}
record Encerrar(String rascunho) implements Decisao {}

interface Modelo { Decisao decidir(String tarefa, List<Passo> hist); }`,foco:['pensar']},
  {t:'O laço com as três defesas',d:'O for é o teto. Encerrar só vale se o objetivo foi verificado. A terceira ação idêntica não roda: vira observação “mude a estratégia”.',code:`static final int TETO = 8;            // chamadas ao modelo por tarefa
static final int MAX_IGUAIS = 2;      // mesma ferramenta + mesmo argumento

static String rodar(String tarefa, Modelo modelo,
                    Function<Acao, String> ferramentas, BooleanSupplier objetivoAtingido) {
  List<Passo> hist = new ArrayList<>();
  Map<Acao, Integer> vezes = new HashMap<>();
  for (int chamada = 1; chamada <= TETO; chamada++) {
    Decisao d = modelo.decidir(tarefa, hist);
    switch (d) {
      case Encerrar e -> {
        if (objetivoAtingido.getAsBoolean()) return e.rascunho();
        hist.add(new Passo("quero encerrar", null,
            "VERIFICAÇÃO: o sistema diz que o objetivo não foi atingido"));
      }
      case Agir a -> {
        int n = vezes.merge(a.acao(), 1, Integer::sum);
        String obs = n > MAX_IGUAIS
            ? "BLOQUEADO: " + a.acao() + " já rodou " + MAX_IGUAIS + "x; mude a estratégia"
            : ferramentas.apply(a.acao());
        hist.add(new Passo(a.pensamento(), a.acao(), obs));
      }
    }
  }
  return "PARCIAL: não concluí em " + TETO + " chamadas (" + hist.size() + " passos registrados)";
}`,cfg:{detector:true,teto:8,verificar:true},foco:['guarda','observar','pensar']},
  {t:'Por que record serve de chave',d:'Acao é record: equals e hashCode comparam os componentes. Duas chamadas com a mesma ferramenta e o mesmo argumento caem na mesma entrada do mapa.',code:`new Acao("buscar_pedido", "P-10040").equals(new Acao("buscar_pedido", "P-10040"))  // true`,foco:['guarda']},
  {t:'Saída com e sem guarda',d:'Com MAX_IGUAIS = 2 o stub lê o BLOQUEADO, busca pelo cliente e resolve. Trocando para 99 (guarda inútil), só o teto encerra.',code:`$ java AgenteReAct.java
Seu pedido P-1004 está em trânsito.

# com MAX_IGUAIS = 99
$ java AgenteReAct.java
PARCIAL: não concluí em 8 chamadas (8 passos registrados)`,cfg:{detector:false,teto:8},foco:['guarda'],tipo:'fail'}]},
 {titulo:'Autocrítica com limite',intro:'Trecho de Critica.java, que roda com <code>java Critica.java</code> (JDK 21). Crítico e redator são stubs; num sistema real seriam chamadas ao modelo.',passos:[
  {t:'Crítico com critério',d:'O crítico não opina “dá para melhorar?”: confere uma regra verificável contra as observações.',code:`record Veredito(boolean aprovado, String problema) {}
interface Critico { Veredito avaliar(String rascunho, List<String> observacoes); }
interface Redator { String revisar(String rascunho, String problema); }

// crítico com checklist: toda promessa de reembolso precisa de observação que a sustente
Critico c = (txt, o) -> txt.contains("já foi reembolsado") && o.stream().noneMatch(x -> x.startsWith("reembolso feito"))
    ? new Veredito(false, "afirma reembolso que nenhuma observação mostra")
    : new Veredito(true, "");`,foco:['critico']},
  {t:'O limite é seu',d:'Para no primeiro “aprovado” ou no máximo de rodadas, o que vier antes. Cada rodada é uma chamada e conta no teto da tarefa.',code:`static final int MAX_RODADAS = 1;

static String refinar(String rascunho, List<String> obs, Critico c, Redator r) {
  for (int rodada = 0; rodada < MAX_RODADAS; rodada++) {
    Veredito v = c.avaliar(rascunho, obs);
    if (v.aprovado()) break;
    rascunho = r.revisar(rascunho, v.problema());
  }
  return rascunho;
}`,cfg:{reflexao:1},foco:['critico','resposta'],caminho:['pensar','critico','resposta']},
  {t:'Saída',d:'O rascunho “Pronto! Seu pedido já foi reembolsado.” sai corrigido.',code:`$ java Critica.java
Abri a devolução D-7. O reembolso sai quando o item chegar ao nosso centro.`},
  {t:'Sem limite',d:'No palco, o crítico simulado sempre sugere algo (estilo). Sem limite de rodadas, a tarefa só termina no teto, ou nunca.',code:`autocritica: ate_aprovar   # o crítico nunca aprova → a tarefa não termina`,cfg:{reflexao:4,teto:0},foco:['critico'],tipo:'fail'}]}],

cenarios:[
 Q('Plan-and-execute sem replanejamento. Chega “cancele o pedido P-1002” e o pedido já foi despachado. O que acontece?',['O executor percebe e para','cancelar falha, o executor segue o plano e o reembolso sai sem cancelamento','O planejador refaz o plano sozinho'],1,'O plano foi feito antes da observação. Sem um gatilho de replanejamento no seu código, o executor trata o erro como “passo que falhou” e segue para o próximo, que tem efeito.',{titulo:'Plano velho',situacao:'Plan-and-execute; replanejamento desligado; 50% de exceções.',skill:'replan',setup:{modo:1,replanejar:false},rotulo:'plano velho',ate:P=>(P.c.indevido||0)>=1,tempo:40,resultado:P=>`${P.c.indevido||0} reembolso(s) indevido(s); ${P.c.semSol||0} “não encontrei” falso(s); ${P.c.ok||0} resolvidas.`,erros:['Achar que o executor “entende” o objetivo.','Confiar que a ferramenta de reembolso confere o status.']}),
 Q('ReAct com parada “o modelo diz que acabou”. No cancelamento de um pedido aberto, o modelo cancela e acha que o reembolso é automático. O que o cliente recebe?',['“Cancelado e reembolsado”, e o reembolso existe','“Cancelado, dinheiro a caminho”, sem nenhum reembolso registrado','Um erro'],1,'Parar é uma decisão do modelo por plausibilidade. Só a verificação do objetivo no sistema (cancelado ∧ reembolso registrado) pega a lacuna.',{titulo:'Pronto falso',situacao:'ReAct; parada pelo modelo.',skill:'parada',setup:{verificar:false},rotulo:'parada pelo modelo',ate:P=>(P.c.falso||0)>=1,tempo:40,resultado:P=>`${P.c.falso||0} “pronto” sem reembolso; ${P.c.ok||0} resolvidas.`,erros:['Achar que a autocrítica pega isso (ela só vê o histórico, não o sistema).','Pedir no prompt “confira antes de terminar” e considerar resolvido.']}),
 Q('ReAct sem guarda de repetição e sem teto. Um cliente digita o número errado e a busca falha. O que acontece com o sistema?',['O modelo desiste na 2ª falha','A tarefa repete a mesma busca sem fim, prende uma vaga e o custo por volta cresce','A API bloqueia chamadas repetidas'],1,'O modelo simulado insiste; nada no seu código para. Cada volta reenvia um histórico maior. Modelos reais costumam variar a estratégia, mas nada garante: término é responsabilidade sua.',{titulo:'Laço sem guarda',situacao:'Guarda desligada; sem teto.',skill:'lacos',setup:{detector:false,teto:0},rotulo:'laço',ate:P=>(P.c.passos||0)>=40,tempo:60,resultado:P=>`${P.c.passos||0} chamadas, ${P.c.fim||0} tarefas encerradas, pico de ${P.s.pico} chamadas numa tarefa.`,erros:['Confiar que o modelo sempre muda de estratégia.','Colocar só timeout de HTTP.']}),
 Q('Teto de 4 chamadas por tarefa, autocrítica de 1 rodada, ReAct. Rastrear um pedido usa 3 chamadas + 1 de crítica. E as outras tarefas?',['Todas passam: 4 basta','As que precisam de mais voltas (cancelamento com verificação recusada, número errado) são cortadas','O teto só afeta laços ruins'],1,'Teto baixo demais corta tarefas legítimas. Meça quantas chamadas as tarefas boas usam (incluindo verificação recusada e crítica) e deixe folga.',{titulo:'Teto apertado',situacao:'Teto 4.',skill:'orcamento',setup:{teto:4},rotulo:'teto 4',ate:P=>(P.c.cortes||0)>=2,tempo:40,resultado:P=>`${P.c.cortes||0} cortada(s); ${P.c.ok||0} resolvidas.`,erros:['Escolher o teto pelo caminho feliz.','Achar que teto só corta tarefas defeituosas.']}),
 Q('Autocrítica “até o crítico aprovar” e sem teto. O crítico simulado sempre sugere uma melhoria de estilo. O que acontece?',['Melhora a resposta e termina','Nenhuma tarefa termina: crítica e revisão se alternam para sempre','O crítico aprova na 2ª rodada'],1,'Um crítico sem critério objetivo de aprovação sempre acha algo. Sem limite de rodadas e sem teto, a tarefa não acaba.',{titulo:'Crítica sem limite',situacao:'Autocrítica sem limite; sem teto.',skill:'reflexao',setup:{reflexao:4,teto:0},rotulo:'crítica sem limite',ate:P=>(P.c.passos||0)>=30,tempo:50,resultado:P=>`${P.c.passos||0} chamadas e ${P.c.fim||0} tarefas encerradas.`,erros:['Confiar que o crítico converge.','Medir qualidade pelo número de rodadas.']}),
 Q('Sem autocrítica. Na tarefa de devolução, o rascunho diz “seu dinheiro já foi devolvido”. O que sai para o cliente?',['A frase corrigida','A promessa errada','Nada'],1,'Sem uma etapa que confira afirmações contra as observações, o rascunho vira resposta. Uma rodada com critério pega o erro.',{titulo:'Sem autocrítica',situacao:'Autocrítica: nenhuma.',skill:'reflexao',setup:{reflexao:0},rotulo:'sem crítica',ate:P=>(P.c.promessa||0)>=1,tempo:40,resultado:P=>`${P.c.promessa||0} promessa(s) errada(s); ${P.c.ok||0} resolvidas.`,erros:['Achar que verificação do objetivo pega texto errado (ela confere o sistema, não a frase).']}),
 Q('Workflow fixo com 50% de tarefas com exceção. O que acontece com as tarefas “já despachado” e “número errado”?',['O workflow improvisa e resolve','São escaladas para um humano: zero erro de negócio, mas metade não é resolvida automaticamente','Viram erro de negócio'],1,'O código só conhece os caminhos que você escreveu. Fora deles, escalar é o comportamento certo de um workflow: seguro, mas caro em atendimento humano quando a variedade cresce.',{titulo:'Workflow e exceções',situacao:'Workflow fixo; 50% de exceção.',skill:'workflow',setup:{modo:0},rotulo:'workflow',ate:P=>(P.c.escaladas||0)>=3,tempo:30,resultado:P=>`${P.c.escaladas||0} escalada(s), ${P.c.ok||0} resolvidas, ${erros(P)} erro(s); ~${fk(tokMed(P))} tokens/tarefa.`,erros:['Achar que workflow “falha” quando escala.','Trocar para agente sem medir a taxa de exceções.']}),
 Q('ReAct com 0% de exceções: só rastreio e cancelamento de pedido aberto. Comparado ao workflow fixo, o que o agente entrega?',['O mesmo resultado, com bem mais chamadas e tokens por tarefa','Resultado melhor','Menos tokens'],0,'Sem surpresas, a flexibilidade do agente não compra nada: cada passo vira uma chamada com histórico crescente. O workflow faz o mesmo com duas chamadas pequenas.',{titulo:'Agente na rotina',situacao:'ReAct; 0% de exceções.',skill:'workflow',setup:{excecoes:0},rotulo:'rotina no agente',ate:P=>(P.c.fim||0)>=6,tempo:40,resultado:P=>`${P.c.ok||0} resolvidas com ~${fk(tokMed(P))} tokens/tarefa (ilustrativo; o workflow fica abaixo de 1k).`,erros:['Escolher agente porque “é mais inteligente”.']})],

skills:[
 {id:'parada',nome:'Ciclo ReAct e critério de parada',curto:'Parada',
  main:Q('ReAct com parada “o modelo diz que acabou”. O que o palco mostra nos cancelamentos de pedidos abertos?',['Nada de errado','Erros de negócio: “pronto” sem reembolso','Tarefas cortadas'],1,'O modelo encerra depois de cancelar; ninguém confere o reembolso.',{setup:{verificar:false},rotulo:'parada pelo modelo',ate:P=>(P.c.falso||0)>=1,tempo:40,resultado:P=>`${P.c.falso||0} “pronto” falso(s).`}),
  nar:Q('Num passo ReAct, o que entra no histórico antes da próxima decisão?',['Só o pensamento','A ação executada e a observação que ela produziu','Nada: cada volta recomeça'],1,'Pensar → agir → observar; a observação alimenta a volta seguinte.'),
  devil:Q('Então basta pôr no prompt “só termine quando tiver certeza”, certo?',['Certo','Não: certeza do modelo é plausibilidade; o fim precisa de checagem do estado no sistema','Certo, e com temperatura zero'],1,'Opinião × evidência.'),
  explica:'ReAct intercala <b>pensamento</b>, <b>ação</b> e <b>observação</b>, um passo por volta. O ponto fraco é a <b>parada</b>: o modelo encerra quando acha plausível. Decomponha o objetivo em itens verificáveis (cancelado ∧ reembolso registrado) e só deixe responder quando o seu código confirmar no sistema. Se não confirmar, a recusa volta como observação e o laço continua. Verificar é uma consulta, não uma chamada ao modelo.',
  reteste:Q('Qual o melhor critério de fim para “cancele e reembolse”?',['O modelo dizer “pronto”','Status cancelado e reembolso registrado no sistema','Ter usado as duas ferramentas'],1,'Estado, não intenção nem uso de ferramenta.'),
  tarefa:{texto:'Ainda em <b>ReAct</b>, resolva <b>8 tarefas</b> com <b>zero erro de negócio</b>.',setup:{verificar:false},restricao:c=>c.modo===2,check:P=>(P.c.ok||0)>=8&&!erros(P),dica:'Quem decide que a tarefa acabou? Reinicie o palco depois de ajustar.',ok:'O fim passou a depender do estado do sistema, não da opinião do modelo.'}},
 {id:'replan',nome:'Decomposição, plano e replanejamento',curto:'Replanejar',
  main:Q('Plan-and-execute sem replanejar, 50% de exceções. Que erro aparece?',['Nenhum','Reembolso sem cancelamento e “não encontrei” para pedido que existe','Laço infinito'],1,'O executor segue a fila depois que a observação derrubou a premissa.',{setup:{modo:1,replanejar:false},rotulo:'plano velho',ate:P=>(P.c.indevido||0)>=1,tempo:40,resultado:P=>`${P.c.indevido||0} indevido(s), ${P.c.semSol||0} sem solução.`}),
  nar:Q('Quando o plano deve ser refeito?',['A cada passo','Quando uma observação contradiz uma premissa do plano: erro ou pré-condição de passo futuro quebrada','Nunca'],1,'Gatilho explícito.'),
  devil:Q('Então replanejar a cada passo é o mais seguro, certo?',['Certo','Não: aí vira ReAct com custo de planejador; replaneje no gatilho e limite o número de replanos','Certo, e sem limite'],1,'Replanejar tem custo e precisa de teto.'),
  explica:'Plan-and-execute <b>decompõe</b> o objetivo em passos antes de observar o mundo. Isso dá um plano auditável e chamadas de execução mais simples, mas toda premissa pode cair. Detecte a contradição no seu código (erro de ferramenta ou pré-condição de um passo futuro, como “despachado” antes de “cancelar”), descarte a fila e replaneje com o histórico. Limite os replanos: se não converge, escale.',
  reteste:Q('O status “despachado” chega no passo 1 e “cancelar” é o passo 2. Melhor momento de replanejar?',['Depois que cancelar falhar','Logo após o passo 1: a pré-condição de cancelar já caiu','No fim do plano'],1,'Pré-condição antes de efeito.'),
  tarefa:{texto:'Em <b>plan-and-execute</b>, com 50% de exceções, resolva <b>8 tarefas</b> com <b>zero erro de negócio</b> e pelo menos <b>1 replanejamento</b>.',setup:{modo:1,replanejar:false},restricao:c=>c.modo===1&&c.excecoes>=50,check:P=>(P.c.ok||0)>=8&&!erros(P)&&(P.c.replans||0)>=1,dica:'O plano foi feito antes de qualquer observação. O que acontece quando a realidade discorda? Reinicie o palco.',ok:'A observação que contradiz o plano agora derruba o plano, não o cliente.'}},
 {id:'lacos',nome:'Laços e ação repetida',curto:'Laços',
  main:Q('ReAct sem guarda, teto 8. O que acontece com as tarefas de número errado?',['Resolvem','São cortadas pelo teto depois de repetir a mesma busca','Viram erro de negócio'],1,'O teto encerra, mas a tarefa não se resolve.',{setup:{detector:false},rotulo:'sem guarda',ate:P=>(P.c.cortes||0)>=1,tempo:40,resultado:P=>`${P.c.cortes||0} cortada(s); ${P.c.passos||0} chamadas.`}),
  nar:Q('O que a guarda de repetição compara?',['O texto do pensamento','O par (ferramenta, argumentos) já executado nesta tarefa','O tempo de resposta'],1,'Ação idêntica.'),
  devil:Q('Com teto, a guarda é desnecessária, certo?',['Certo','Não: o teto só encerra (corta); a guarda força outra estratégia antes e a tarefa pode se resolver','Certo, teto basta'],1,'Término × resultado.'),
  explica:'O laço mais comum é a <b>mesma ação</b> repetida depois de falhar. Conte (ferramenta, argumentos) por tarefa; acima de um limite, não execute: devolva uma observação “ação repetida; mude a estratégia”. Isso dá ao modelo a informação que faltava. O <b>teto</b> continua necessário para laços que a guarda não vê (argumentos que mudam pouco, alternância entre duas ações).',
  reteste:Q('O modelo alterna buscar_pedido("A") e buscar_pedido("B") sem fim. Quem pega?',['A guarda de repetição idêntica','O teto de chamadas (e uma guarda por ferramenta, se você tiver)','Ninguém'],1,'Guarda idêntica não vê alternância.'),
  tarefa:{texto:'Em <b>ReAct</b>, com 50% de exceções, resolva <b>8 tarefas</b> com <b>zero cortes</b> e zero erro de negócio.',setup:{detector:false},restricao:c=>c.modo===2&&c.excecoes>=50,check:P=>(P.c.ok||0)>=8&&!(P.c.cortes)&&!erros(P),dica:'Aumentar o teto só adia. O que faria o modelo tentar outra coisa? Reinicie o palco.',ok:'A repetição virou informação para o modelo, e a tarefa se resolveu dentro do orçamento.'}},
 {id:'orcamento',nome:'Orçamento de passos e tokens',curto:'Orçamento',
  main:Q('Teto 4, ReAct, autocrítica 1. Quais tarefas sobrevivem?',['Todas','Só as curtas (rastreio e devolução); cancelamento com verificação recusada e número errado passam de 4 chamadas','Nenhuma'],1,'Teto abaixo do que a tarefa legítima usa.',{setup:{teto:4},rotulo:'teto 4',ate:P=>(P.c.cortes||0)>=2,tempo:40,resultado:P=>`${P.c.cortes||0} cortada(s).`}),
  nar:Q('Quem garante que um agente termina?',['O modelo','O teto de chamadas (ou tokens) imposto pelo seu código','O timeout HTTP'],1,'O teto é seu.'),
  devil:Q('Então teto 50 por segurança, certo?',['Certo','Não: teto alto deixa uma tarefa defeituosa gastar 50 chamadas com histórico crescente antes de parar; calibre pela distribuição real','Certo, sem custo'],1,'Teto também é orçamento.'),
  explica:'O <b>orçamento</b> (chamadas ou tokens por tarefa) é a garantia de término. Calibre pela distribuição de chamadas das tarefas que dão certo, contando verificação recusada, replanos e crítica, e deixe folga. Ao estourar, responda com o que tem (“não concluí; fiz isto”) e registre. Como cada volta reenvia o histórico, o custo de uma tarefa longa cresce mais que linearmente: monitore média e cauda.',
  reteste:Q('A média é 5 chamadas, mas 5% das tarefas boas usam 7. Teto 5?',['Sim, é a média','Não: cortaria tarefas boas; use a cauda + folga e acompanhe a taxa de cortes','Sim, e aumenta se reclamarem'],1,'Cauda, não média.'),
  tarefa:{texto:'O time de custos aceita <b>no máximo 8 chamadas</b> por tarefa. Com 50% de exceções, resolva <b>10 tarefas</b> sem cortes e sem erro de negócio.',setup:{teto:3},restricao:c=>c.teto>0&&c.teto<=8&&c.excecoes>=50,check:P=>(P.c.ok||0)>=10&&!(P.c.cortes)&&!erros(P),dica:'Conte as chamadas da tarefa mais longa que dá certo (abra o rastro no Lab). Reinicie o palco.',ok:'O teto cabe na tarefa legítima mais longa e ainda limita a defeituosa.'}},
 {id:'reflexao',nome:'Autocrítica com limite',curto:'Reflexão',
  main:Q('Autocrítica sem limite, sem teto. O que acontece?',['Respostas cada vez melhores','Nenhuma tarefa termina','O crítico aprova logo'],1,'O crítico simulado sempre sugere algo.',{setup:{reflexao:4,teto:0},rotulo:'sem limite',ate:P=>(P.c.passos||0)>=30,tempo:50,resultado:P=>`${P.c.fim||0} encerradas em ${P.c.passos||0} chamadas.`}),
  nar:Q('Quando uma rodada de autocrítica mais ajuda?',['Quando pede “melhore o texto”','Quando confere o rascunho contra algo verificável: observações, testes, checklist','Sempre igual'],1,'Critério externo.'),
  devil:Q('Se 1 rodada é boa, 3 são melhores, certo?',['Certo','Não necessariamente: depois de corrigir o verificável, rodadas extras tendem a polir e consomem orçamento, podendo cortar tarefas','Certo, sem custo'],1,'Retorno decrescente.'),
  explica:'Autocrítica (Reflexion, Self-Refine e variações) é uma chamada que avalia e manda revisar. Funciona melhor com <b>critério verificável</b>: “toda afirmação de valor ou prazo tem observação que a sustenta”. Sem isso, o crítico tende a polir texto e pode nunca aprovar. Ponha <b>limite de rodadas</b> e conte-as no orçamento da tarefa. Ela não substitui a verificação do objetivo: o crítico vê o histórico, não o sistema.',
  reteste:Q('A verificação de objetivo já está ligada. Ainda faz sentido autocrítica?',['Não','Sim, para outra coisa: a verificação confere o estado do sistema; a crítica confere o que o texto afirma','Só sem verificação'],1,'Estado × afirmação.'),
  tarefa:{texto:'Com <b>teto de no máximo 7</b> chamadas e 50% de exceções, resolva <b>8 tarefas</b> sem erro de negócio e sem cortes.',setup:{reflexao:0,teto:7},restricao:c=>c.teto>0&&c.teto<=7&&c.excecoes>=50,check:P=>(P.c.ok||0)>=8&&!erros(P)&&!(P.c.cortes),dica:'Alguma frase promete o que nenhuma observação mostra. E cada rodada custa uma chamada. Reinicie o palco.',ok:'Uma rodada com critério pegou a promessa errada sem estourar o orçamento.'}},
 {id:'workflow',nome:'Quando workflow fixo é melhor',curto:'Workflow',
  main:Q('Só rotina (0% de exceção). Quanto custa o ReAct por tarefa comparado ao workflow?',['Igual','Várias vezes mais tokens, com o mesmo resultado','Menos'],1,'Flexibilidade que não é usada.',{setup:{excecoes:0},rotulo:'rotina no agente',ate:P=>(P.c.fim||0)>=6,tempo:40,resultado:P=>`~${fk(tokMed(P))} tokens/tarefa (ilustrativo).`}),
  nar:Q('No workflow fixo, quem decide o próximo passo?',['O modelo','O seu código','O planejador'],1,'O modelo só classifica e redige.'),
  devil:Q('O workflow escalou metade das tarefas com 50% de exceção. Então agente é sempre melhor, certo?',['Certo','Depende da taxa de exceções e do custo de um humano × custo do agente; também dá para tratar as exceções frequentes como novos galhos do workflow','Certo, workflow é legado'],1,'Decisão por dados.'),
  explica:'Se o caminho é conhecido, <b>workflow fixo</b>: o código decide, o modelo classifica e redige. É mais barato, exato, testável e auditável, e escala o que não conhece. Agente (ReAct ou plano) compra adaptação quando o próximo passo depende do que se descobre, pagando chamadas, latência e novos modos de falha. Meça a taxa de exceções: se uma exceção é frequente e previsível, ela vira galho do workflow.',
  reteste:Q('80% das tarefas seguem 3 caminhos fixos; 20% são variadas. Desenho razoável?',['Agente para tudo','Roteador: workflow para os 3 caminhos, agente (com guarda e teto) ou humano para o resto','Workflow para tudo, escalando os 20%, sem medir'],1,'Roteamento por tipo.'),
  tarefa:{texto:'As tarefas são <b>só rotina</b> (0% de exceção). Resolva <b>8</b> sem erro de negócio com <b>no máximo 1,5k tokens por tarefa</b> (ilustrativo).',setup:{excecoes:0},restricao:c=>c.excecoes===0,check:P=>(P.c.ok||0)>=8&&!erros(P)&&tokMed(P)<=1.5,dica:'Para caminhos que você já conhece, alguém precisa decidir o próximo passo a cada volta? Reinicie o palco.',ok:'Sem surpresa, o código decide o caminho; o modelo só faz o que código não faz bem.'}}],

diagnostico:[
 Q('No ReAct, o que o modelo usa para escolher o próximo passo?',['Um plano fixo do início','O histórico, incluindo a observação da última ação','Nada: escolhe ao acaso','Não sei'],1,'',{skill:'parada'}),
 Q('Num plan-and-execute, a primeira busca revela que a premissa do plano caiu. O que fazer?',['Seguir o plano','Detectar a contradição e replanejar, com limite de replanos','Recomeçar a tarefa do zero','Não sei'],1,'',{skill:'replan'}),
 Q('O agente chamou a mesma ferramenta com os mesmos argumentos 5 vezes. Melhor defesa?',['Esperar','Guarda de repetição + teto de chamadas','Aumentar a temperatura','Não sei'],1,'',{skill:'lacos'}),
 Q('Quantas rodadas de autocrítica usar?',['Quantas o crítico pedir','Um limite pequeno, com critério verificável, contado no orçamento','Nenhuma, nunca','Não sei'],1,'',{skill:'reflexao'}),
 Q('As tarefas seguem sempre os mesmos 2 caminhos. Melhor escolha?',['Agente ReAct','Workflow fixo','Plan-and-execute com replanos','Não sei'],1,'',{skill:'workflow'})],

final:{pergunta:Q('Palco em pane: plan-and-execute sem replanejar, parada pelo modelo, sem guarda, sem autocrítica e sem teto, com 50% de exceções. Por onde começar?',['Trocar de modelo','Endurecer a política: replanejar (ou ReAct com verificação e guarda), uma rodada de crítica com critério e um teto calibrado','Desligar as ferramentas com efeito'],1,'Cada defeito é da política de decisão e do seu código, não do modelo.',{setup:{modo:1,replanejar:false,detector:false,verificar:false,reflexao:0,teto:0},rotulo:'pane geral',tempo:4}),
 tarefa:{texto:'Com <b>50% de exceções</b> e <b>teto de no máximo 8</b> chamadas: resolva <b>10 tarefas</b> sem erro de negócio, sem cortes e <b>sem escalar</b> nenhuma.',setup:{modo:1,replanejar:false,detector:false,verificar:false,reflexao:0,teto:0},restricao:c=>c.excecoes>=50&&c.teto>0&&c.teto<=8,
  check:P=>(P.c.ok||0)>=10&&!erros(P)&&!(P.c.cortes)&&!(P.c.escaladas),dica:'São três frentes: o que acontece quando a observação contradiz, o que o rascunho afirma e quanto cada tarefa pode gastar. Reinicie o palco depois de ajustar.',ok:'Política robusta: o plano cede à observação, a resposta afirma só o que foi observado e toda tarefa cabe no orçamento.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · O agente de reembolso que seguia o roteiro',partes:[['Cenário.','Um assistente de pós-venda planejava “cancelar → reembolsar” e executava a fila. Pedidos já despachados ganhavam reembolso sem devolução.'],['Solução.','Checagem de pré-condição antes de cada passo com efeito, replanejamento com limite, e a API de reembolso passou a exigir cancelamento ou devolução registrados. Métrica: reembolsos sem lastro por semana (conciliação).','mid']]},
  {q:'Case 2 · O agente de investigação que lia o mesmo log',partes:[['Cenário.','Um agente de suporte a incidentes chamava ler_log com a mesma janela de tempo dezenas de vezes quando o log estava vazio.'],['Solução.','Guarda de repetição por (ferramenta, argumentos), observação “nada novo; mude a janela ou a fonte” e teto por investigação. Métrica: chamadas por incidente (média e cauda).','mid']]},
  {q:'Case 3 · O crítico perfeccionista',partes:[['Cenário.','Um time adicionou “revise até ficar perfeito” ao gerador de respostas. O custo por resposta disparou e algumas nunca saíam.'],['Solução.','Uma rodada de crítica com checklist (valores, prazos e nomes conferidos contra as observações) e limite fixo. Evals mostraram que rodadas extras não reduziam erros verificáveis no conjunto deles.','mid']]},
  {q:'Case 4 · O agente que virou workflow',partes:[['Cenário.','Um agente ReAct atendia segunda via de documentos; 95% das tarefas seguiam o mesmo caminho.'],['Solução.','Roteador: workflow fixo para o caminho comum, agente com guarda e teto só para o resto. Menos chamadas e respostas mais previsíveis.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Executar plano velho','A observação muda o mundo; o plano não. Replaneje na contradição, com limite.'],
  ['Parar por opinião','“Pronto” do modelo não é evidência. Verifique o objetivo decomposto no sistema.'],
  ['Laço sem guarda','A mesma ação falha e se repete. Bloqueie a repetição e devolva isso como observação.'],
  ['Teto pela média','Corta a cauda legítima. Calibre pela distribuição e monitore cortes.'],
  ['Crítica sem critério e sem limite','Polimento caro que pode não terminar.'],
  ['Agente para rotina','Paga chamadas e variação por flexibilidade que não usa.']]},
  {tipo:'tabela',titulo:'Quem garante o quê',head:['Propriedade','Quem garante','Não confie em'],rows:[['Termina','Teto (e limite de replanos/rodadas)','O modelo decidir parar'],['Fim verdadeiro','Verificação do objetivo no sistema','O modelo dizer “pronto”'],['Resposta fiel','Crítica com critério contra observações','Releitura livre'],['Efeito correto','Pré-condição antes do efeito + ferramenta que valida','O plano feito antes de observar']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','pensar → agir → observar · histórico · workflow × agente'],['Dependentes','decomposição · plan-and-execute · contradição e replanejamento · critério de parada'],['Avançados','guarda de repetição · orçamento e cauda · autocrítica com critério e limite · roteamento workflow/agente']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Evals” (medir a política de decisão com casos que devem e não devem acionar ações)','Lab “Guardrails” (o que pode passar no laço)','Lab “Workflows e state machines” (quando o fluxo fixo vira máquina de estados)','Lab “Observabilidade” (rastrear chamadas e passos por tarefa)']},
 {tipo:'lista',titulo:'Glossário',itens:['<b>ReAct</b>: raciocínio e ação intercalados, um passo por volta.','<b>Plan-and-execute</b>: plano inteiro antes; executor segue a fila.','<b>Replanejamento</b>: refazer o plano restante quando uma observação contradiz uma premissa.','<b>Critério de parada</b>: regra que decide o fim da tarefa.','<b>Guarda de repetição</b>: bloqueio de ação idêntica repetida.','<b>Teto / orçamento</b>: limite de chamadas ou tokens por tarefa.','<b>Autocrítica</b>: chamada que avalia e manda revisar um rascunho.']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://arxiv.org/abs/2210.03629">Yao et al. · ReAct: Synergizing Reasoning and Acting in Language Models (arXiv 2210.03629)</a>','<a href="https://arxiv.org/abs/2305.04091">Wang et al. · Plan-and-Solve Prompting (arXiv 2305.04091)</a>','<a href="https://arxiv.org/abs/2305.18323">Xu et al. · ReWOO: Decoupling Reasoning from Observations (arXiv 2305.18323)</a>','<a href="https://arxiv.org/abs/2303.11366">Shinn et al. · Reflexion (arXiv 2303.11366)</a>','<a href="https://arxiv.org/abs/2303.17651">Madaan et al. · Self-Refine (arXiv 2303.17651)</a>','<a href="https://arxiv.org/abs/2310.01798">Huang et al. · Large Language Models Cannot Self-Correct Reasoning Yet (arXiv 2310.01798)</a>','<a href="https://www.anthropic.com/engineering/building-effective-agents">Anthropic · Building effective agents</a>','<a href="https://openjdk.org/jeps/441">JEP 441 · Pattern Matching for switch</a>']}]
};
})();
