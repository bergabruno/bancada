/* Tema: Chunking avançado. Documento, perguntas e números fictícios/ilustrativos: a "relevância" do palco é uma regra explícita (densidade do assunto + contexto), não um modelo de embeddings. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const f2=v=>v.toFixed(2).replace('.',',');

/* ---------- documento fictício: Guia da plataforma Vela (v1 obsoleta + v2 vigente) ----------
   cada unidade = [tipo, tokens (ilustrativos), assuntos, texto]. tipo: h título, p parágrafo, code bloco, th cabeçalho de tabela, row linha */
const U=[],SECS={},SEC_ORD=[];
function sec(id,doc,nome,path,key,units){SECS[id]={id,doc,nome,path,key};SEC_ORD.push(id);units.forEach(([k,tok,t,txt],i)=>U.push({id:id+'.'+i,sec:id,doc,k,tok,t,txt}))}
sec('v1pro',1,'v1 Pro','Guia Vela v1 › Planos › Pro','pro',[['h',6,['plano'],'## Plano Pro'],['p',14,['plano'],'Inclui cinco projetos e dez usuários.'],['p',12,['ret'],'Os logs ficam guardados por 60 dias.']]);
sec('v1web',1,'v1 Webhooks','Guia Vela v1 › Webhooks','webhook',[['h',5,['web'],'## Webhooks'],['p',22,['web','assin'],'Cada envio leva o cabeçalho X-Vela-Token com o token fixo da conta.'],['p',10,['web','assin'],'Confira o token antes de processar.']]);
sec('intro',2,'Introdução','Guia Vela v2','guia',[['h',8,['guia'],'# Guia da plataforma Vela (v2)'],['p',16,['guia'],'Este guia descreve planos, integrações, limites e políticas.']]);
sec('basico',2,'Básico','Guia Vela v2 › Planos › Básico','basico',[['h',6,['plano'],'## Plano Básico'],['p',14,['plano'],'Inclui um projeto e até três usuários.'],['p',12,['ret'],'Os logs ficam guardados por 30 dias.'],['p',14,['plano','reemb'],'Cancelar no meio do mês não gera reembolso proporcional.']]);
sec('pro',2,'Pro','Guia Vela v2 › Planos › Pro','pro',[['h',6,['plano'],'## Plano Pro'],['p',14,['plano'],'Inclui dez projetos e usuários ilimitados.'],['p',12,['ret'],'Os logs ficam guardados por 90 dias.']]);
sec('webhook',2,'Webhooks','Guia Vela v2 › Webhooks','webhook',[['h',8,['web'],'## Webhooks com assinatura'],['p',16,['web'],'Crie um segredo em Integrações › Webhooks.'],['p',24,['web','assin'],'Cada envio leva o cabeçalho X-Vela-Assinatura com o HMAC-SHA256 do corpo.'],['p',18,['web','assin'],'Valide a assinatura antes de processar e rejeite se divergir.'],['code',110,['web','assin'],'```yaml … (bloco de configuração, 10 linhas) ```'],['p',18,['web'],'Reenvios acontecem até cinco vezes, com espera crescente.']]);
const ROWS=[['/eventos','120','600','3000'],['/projetos','30','120','600'],['/usuarios','30','120','600'],['/logs','60','300','1200'],['/exportar','5','20','100'],['/webhooks','60','300','1500'],['/relatorios','10','60','300'],['/auth','20','60','200']];
sec('limites',2,'Limites','Guia Vela v2 › Limites por endpoint','limites',[['h',7,['lim'],'## Limites por endpoint (req/min)'],['th',18,['lim'],'| Endpoint | Básico | Pro | Empresa |']].concat(ROWS.map(r=>['row',14,r[0]==='/relatorios'?['lim','rel']:['lim'],'| '+r.join(' | ')+' |'])));
sec('incid',2,'Incidentes','Guia Vela v2 › Incidentes','incidente',[['h',5,['inc'],'## Incidentes'],
 ['p',20,['inc','esc'],'Incidente é qualquer falha que afete clientes em produção.'],['p',20,['inc','esc'],'Quem detecta abre o registro e avisa o plantão.'],['p',20,['inc','esc'],'Severidade 1: sem serviço. Severidade 2: serviço degradado.'],['p',20,['inc','esc'],'Sem resposta do plantão em 15 minutos, escale para a liderança.'],['p',20,['inc','esc'],'A liderança decide se aciona outras equipes.'],
 ['p',18,['inc','com'],'A comunicação ao cliente é feita pela página de status.'],['p',18,['inc','com'],'A primeira atualização sai em até 4 horas após a confirmação.'],['p',18,['inc','com'],'Depois, novas atualizações saem a cada 2 horas até o encerramento.']]);
sec('notif',2,'Notificações','Guia Vela v2 › Notificações','notificacoes',[['h',5,['notif'],'## Notificações'],['p',16,['notif','com'],'Avisos ao cliente sobre faturas são enviados por e-mail.'],['p',12,['notif'],'Lembretes de vencimento saem 3 dias antes.'],['p',12,['notif','reemb'],'O comprovante de reembolso também vai por e-mail.']]);
sec('reemb',2,'Reembolso','Guia Vela v2 › Reembolso','reembolso',[['h',5,['reemb'],'## Reembolso'],['p',14,['reemb','cond'],'O reembolso pode ser pedido em três situações.'],['p',10,['cond'],'Primeira: cobrança em duplicidade.'],['p',14,['cond'],'Segunda: indisponibilidade acima do SLA no mês.'],['p',14,['cond'],'Terceira: cancelamento em até 7 dias da contratação.'],['p',14,['reemb'],'O pedido é feito no painel, em Faturamento.']]);
sec('agente',2,'Agente','Guia Vela v2 › Agente local','agente',[['h',5,['agente'],'## Agente local'],['p',12,['agente','porta'],'O agente escuta na porta 7070 por padrão.'],['p',12,['agente'],'Para mudar a porta, edite agente.yml.']]);
const DOCS={1:[],2:[]};U.forEach(u=>{const L=DOCS[u.doc];u.a=L.length?L[L.length-1].b:0;u.b=u.a+u.tok;L.push(u)});
const UID={};U.forEach(u=>UID[u.id]=u);
const TOK_V2=DOCS[2].reduce((s,u)=>s+u.tok,0);
const QS=[
 {id:'q1',txt:'Por quantos dias o plano Pro guarda os logs?',topic:'ret',area:'plano',key:'pro',ans:['pro.2'],tipo:'precisa de contexto',curto:'contexto'},
 {id:'q2',txt:'Como validar a assinatura do webhook?',topic:'assin',area:'web',ans:['webhook.2','webhook.3','webhook.4'],tipo:'texto + código',curto:'código'},
 {id:'q3',txt:'Qual o limite de /relatorios no plano Empresa?',topic:'rel',area:'lim',ans:['limites.1','limites.8'],tipo:'tabela',curto:'tabela'},
 {id:'q4',txt:'Como e em quanto tempo o cliente é avisado de um incidente?',topic:'com',area:'inc',ans:['incid.6','incid.7'],tipo:'troca de assunto',curto:'assunto'},
 {id:'q5',txt:'Em quais situações cabe reembolso?',topic:'reemb',area:'cond',ans:['reemb.1','reemb.2','reemb.3','reemb.4'],tipo:'lista',curto:'lista'},
 {id:'q6',txt:'Qual a porta padrão do agente?',topic:'porta',area:'agente',ans:['agente.1'],tipo:'fato simples',curto:'fato'}];
const QID={};QS.forEach(q=>QID[q.id]=q);
const CAB=10,ORC=600; /* tokens do cabeçalho contextual e orçamento de contexto (ilustrativos) */
const EST=['tamanho fixo','recursivo','por estrutura','semântico'];

/* ---------- chunkers ---------- */
function mk(doc,a,b,extra,pai){const partes=[];for(const u of DOCS[doc]){const x=Math.max(a,u.a),y=Math.min(b,u.b);if(y>x)partes.push({u,a:x,b:y})}return {doc,a,b,partes,extra:extra||[],pai}}
function fixo(doc,a0,b0,tam,ov,pai){const out=[];const passo=Math.max(1,tam-ov);for(let a=a0;a<b0;a+=passo){out.push(mk(doc,a,Math.min(b0,a+tam),null,pai));if(a+tam>=b0)break}return out}
const somaTok=l=>l.reduce((s,u)=>s+u.tok,0);
/* recursivo: junta unidades inteiras até tam; unidade maior que tam cai para separadores menores (aqui: corte por tokens) */
function recursivo(lista,tam,ov,pai){const out=[];let cur=[];
 const fecha=()=>{if(!cur.length)return;out.push(mk(cur[0].doc,cur[0].a,cur[cur.length-1].b,null,pai));let keep=[];for(let i=cur.length-1;i>=0;i--){if(somaTok(keep)+cur[i].tok>ov)break;keep.unshift(cur[i])}cur=keep.length===cur.length?[]:keep};
 for(const u of lista){if(u.tok>tam){fecha();cur=[];fixo(u.doc,u.a,u.b,tam,0,pai).forEach(c=>out.push(c));continue}
  if(somaTok(cur)+u.tok>tam)fecha();cur.push(u)}
 if(cur.length)out.push(mk(cur[0].doc,cur[0].a,cur[cur.length-1].b,null,pai));return out}
/* semântico: similaridade ILUSTRATIVA entre frases vizinhas (mesmos assuntos .9, algum em comum .6, nenhum .2); quebra abaixo do limiar */
function simAdj(x,y){const s=new Set(x.t);const comum=y.t.filter(t=>s.has(t)).length;if(comum===x.t.length&&comum===y.t.length)return .9;return comum?.6:.2}
function semantico(lista,tam,lim,pai){const out=[];let cur=[];
 const fecha=()=>{if(cur.length)out.push(mk(cur[0].doc,cur[0].a,cur[cur.length-1].b,null,pai));cur=[]};
 lista.forEach(u=>{if(u.tok>tam){fecha();fixo(u.doc,u.a,u.b,tam,0,pai).forEach(c=>out.push(c));return}
  if(cur.length&&(simAdj(cur[cur.length-1],u)<lim-1e-9||somaTok(cur)+u.tok>tam))fecha();cur.push(u)});fecha();return out}
/* por estrutura: nunca cruza seção; o título vira metadado (não entra no texto); código é atômico; tabela em blocos com o cabeçalho repetido */
function estrutura(lista,tam,pai){const out=[];const porSec={};lista.forEach(u=>(porSec[u.sec]=porSec[u.sec]||[]).push(u));
 for(const s in porSec){const us=porSec[s].filter(u=>u.k!=='h');const th=us.find(u=>u.k==='th');let cur=[],tk=0;
  const fecha=()=>{if(!cur.length)return;const rep=th&&cur[0].k==='row'?[th.id]:[];const c=mk(cur[0].doc,cur[0].a,cur[cur.length-1].b,rep,pai);c.tokExtra=rep.length?th.tok:0;out.push(c);cur=[];tk=0};
  for(const u of us){if(cur.length&&tk+u.tok>tam)fecha();tk+=u.tok+(th&&u.k==='row'&&!cur.length?th.tok:0);cur.push(u)}
  fecha()}
 return out}
function chunkar(c){const out=[];
 for(const d of [1,2]){const lista=DOCS[d];
  const grupos=c.pai?SEC_ORD.filter(s=>SECS[s].doc===d).map(s=>lista.filter(u=>u.sec===s)):[lista];
  for(const g of grupos){const pai=c.pai?g[0].sec:null;let cs;
   if(c.estrategia===0)cs=fixo(d,g[0].a,g[g.length-1].b,c.tam,c.ov,pai);
   else if(c.estrategia===1)cs=recursivo(g,c.tam,c.ov,pai);
   else if(c.estrategia===2)cs=estrutura(g,c.tam,pai);
   else cs=semantico(g,c.tam,c.lim,pai);
   out.push(...cs)}}
 out.forEach((ch,i)=>{ch.i=i;ch.tok=ch.b-ch.a+(ch.tokExtra||0)+(c.cab?CAB:0);ch.sec=ch.partes[0].u.sec;
  ch.inteiras=new Set(ch.partes.filter(p=>p.a===p.u.a&&p.b===p.u.b).map(p=>p.u.id).concat(ch.extra));
  ch.cortes=ch.partes.filter(p=>!(p.a===p.u.a&&p.b===p.u.b)).length;
  ch.keys=new Set(ch.partes.filter(p=>p.u.k==='h'&&ch.inteiras.has(p.u.id)).map(p=>SECS[p.u.sec].key));
  if(c.cab)ch.keys.add(SECS[ch.sec].key)});
 return out}
/* relevância ILUSTRATIVA: 0,30 + 0,50 × densidade do assunto + 0,15 se o contexto pedido (ex.: "Pro") está no chunk */
function relevancia(q,ch){let rel=0;for(const p of ch.partes){const w=p.u.t.includes(q.topic)?1:p.u.t.includes(q.area)?.4:0;rel+=w*(p.b-p.a)}
 for(const id of ch.extra){const u=UID[id];rel+=(u.t.includes(q.area)?.4:0)*u.tok}
 if(!rel)return .05;return .3+.5*rel/ch.tok+(q.key&&ch.keys.has(q.key)?.15:0)}
function paiItem(c,s){const us=U.filter(u=>u.sec===s);const it=mk(us[0].doc,us[0].a,us[us.length-1].b,null,s);it.tok=it.b-it.a+(c.cab?CAB:0);it.inteiras=new Set(us.map(u=>u.id));it.keys=new Set([SECS[s].key]);it.parent=true;it.sec=s;return it}
function consultar(c,q,chunks){
 const pool=c.filtro?chunks.filter(ch=>ch.doc===2):chunks;
 const rank=pool.map(ch=>({ch,s:relevancia(q,ch)})).sort((x,y)=>y.s-x.s||x.ch.i-y.ch.i);
 const top=rank.slice(0,c.topk);
 let itens=top.map(r=>r.ch);
 if(c.pai){const vistos=new Set();itens=[];for(const r of top){const p=r.ch.pai;if(vistos.has(p))continue;vistos.add(p);itens.push(paiItem(c,p))}}
 const usados=[];let tokens=0,fora=0;for(const it of itens){if(tokens+it.tok>ORC){fora++;continue}usados.push(it);tokens+=it.tok}
 const tem=id=>usados.some(it=>it.inteiras.has(id));
 const parcial=id=>usados.some(it=>it.partes.some(p=>p.u.id===id));
 const n=q.ans.filter(tem).length;
 const velho=usados.some(it=>it.doc===1&&it.partes.some(p=>p.u.t.includes(q.topic)));
 let tone,motivo;
 if(velho){tone='fail';motivo='versão antiga no prompt'}
 else if(n===q.ans.length){const amb=q.key&&!usados.some(it=>it.inteiras.has(q.ans[0])&&it.keys.has(q.key));tone=amb?'mid':'ok';motivo=amb?'ambígua: falta o contexto':'resposta inteira'}
 else if(n>0||q.ans.some(parcial)){tone='mid';motivo='incompleta ('+n+' de '+q.ans.length+' trechos inteiros)'}
 else{tone='fail';motivo='a resposta não chegou'}
 return {tone,motivo,tokens,fora,n,velho,top:top.map(r=>({ch:r.ch,s:r.s})),usados}}

/* ---------- estado do palco ---------- */
const KEYS=['estrategia','tam','ov','lim','cab','pai','filtro','topk'];
const sig=c=>KEYS.map(k=>String(c[k])).join('|');
function chunksDe(P){const s=P.s,g=sig(P.cfg);if(!s.cache||s.cache.sig!==g){s.cache={sig:g,chunks:chunkar(P.cfg)};s.ingerir=true}return s.cache.chunks}
const rodada=P=>(P.s.hist||[]).filter(r=>r.sig===sig(P.cfg)).slice(-6);
const recall=h=>h.length?h.filter(r=>r.tone==='ok').length/h.length:0;
const tokMed=h=>h.length?h.reduce((a,r)=>a+r.tokens,0)/h.length:0;
const rodadaOk=P=>{const h=rodada(P);return h.length>=6&&h.every(r=>r.tone==='ok')};
const pctS=v=>Math.round(v*100)+'%';
const nomeCh=ch=>SECS[ch.sec].nome+(ch.doc===1?' ⚠':'')+' · '+ch.tok+' tk'+(ch.cortes?' ✂':'');

function consulta(P){const c=P.cfg,s=P.s,chunks=chunksDe(P),q=QS[s.i%QS.length];s.i++;
 const r=consultar(c,q,chunks);
 const rec={n:s.i,q:q.id,sig:sig(c),tone:r.tone,motivo:r.motivo,tokens:r.tokens,fora:r.fora,velho:r.velho,
  top:r.top.map(x=>({nome:nomeCh(x.ch),s:x.s,doc:x.ch.doc})),usados:r.usados.map(it=>it.parent?'pai '+SECS[it.sec].nome+' · '+it.tok+' tk':nomeCh(it))};
 const fim=()=>{s.ult=rec;s.hist.push(rec);if(s.hist.length>60)s.hist.shift();
  P.count('cons');if(rec.tone==='mid')P.count('inc');if(rec.velho)P.count('velha');P.win('q',rec.tone);
  P.log('consulta',{q:q.id,tone:rec.tone,motivo:rec.motivo,tokens:rec.tokens})};
 const t2=r.velho?'fail':'ok';
 P.send('idx','busca','ok',()=>P.send('busca','filtro',c.filtro?'ok':'mid',()=>P.send('filtro','topk',t2,()=>P.send('topk','pai',c.pai?'mid':'ok',()=>P.send('pai','prompt',r.fora?'mid':'ok',()=>P.send('prompt','aval',rec.tone,fim))))))}

const palco={
 nodes:[
  {id:'doc',label:'Documento',x:.1,y:.16},{id:'chunker',label:'Chunker',x:.36,y:.16},{id:'cab',label:'Cabeçalho',x:.62,y:.16},{id:'idx',label:'Índice',x:.88,y:.16},
  {id:'busca',label:'Busca',x:.88,y:.5},{id:'filtro',label:'Filtro',x:.62,y:.5},{id:'topk',label:'Top-k',x:.36,y:.5},{id:'pai',label:'Pai',x:.1,y:.5},
  {id:'prompt',label:'Prompt',x:.1,y:.84},{id:'aval',label:'Avaliação',x:.36,y:.84}],
 edges:[{from:'doc',to:'chunker'},{from:'chunker',to:'cab'},{from:'cab',to:'idx'},{from:'idx',to:'busca'},{from:'busca',to:'filtro'},{from:'filtro',to:'topk'},{from:'topk',to:'pai'},{from:'pai',to:'prompt'},{from:'prompt',to:'aval'}],
 defaults:{estrategia:2,tam:200,ov:0,lim:.5,cab:true,pai:false,filtro:true,topk:3},
 controls:[
  {type:'range',key:'estrategia',label:'Estratégia de corte',min:0,max:3,fmt:v=>EST[v]},
  {type:'range',key:'tam',label:'Tamanho máximo do chunk',min:30,max:400,step:10,fmt:v=>v+' tokens'},
  {type:'range',key:'ov',label:'Sobreposição (fixo e recursivo)',min:0,max:100,step:10,fmt:v=>v+' tokens'},
  {type:'range',key:'lim',label:'Limiar de quebra (semântico)',min:.3,max:.95,step:.05,fmt:v=>v.toFixed(2).replace('.',',')},
  {type:'toggle',key:'cab',label:'Cabeçalho contextual no chunk',onTxt:'documento › seção no texto',offTxt:'só o texto do trecho'},
  {type:'toggle',key:'pai',label:'Parent-document (small-to-big)',onTxt:'busca o filho, entrega a seção',offTxt:'entrega o próprio chunk'},
  {type:'toggle',key:'filtro',label:'Filtro de metadado versão = 2',onTxt:'só a versão vigente',offTxt:'v1 e v2 misturadas'},
  {type:'range',key:'topk',label:'Top-k (chunks recuperados)',min:1,max:5}],
 presets:[
  {label:'Por estrutura + cabeçalho + filtro',cfg:{}},
  {label:'Janela fixa de 200, sem sobreposição',cfg:{estrategia:0,tam:200,ov:0}},
  {label:'Janela fixa de 200 com 50 de sobreposição',cfg:{estrategia:0,tam:200,ov:50}},
  {label:'Recursivo de 100',cfg:{estrategia:1,tam:100}},
  {label:'Semântico com limiar alto',cfg:{estrategia:3,lim:.7}},
  {label:'Chunks minúsculos (30)',cfg:{tam:30}},
  {label:'Chunks minúsculos + pai',cfg:{tam:30,pai:true}},
  {label:'Sem cabeçalho',cfg:{cab:false}},
  {label:'Sem filtro de versão',cfg:{filtro:false}},
  {label:'Janela fixa gigante (400)',cfg:{estrategia:0,tam:400}}],
 counters:[
  {key:'recC',label:'Recall@k (rodada de 6)',get:P=>{const h=rodada(P);return h.length?pctS(recall(h))+(h.length<6?' ('+h.length+'/6)':''):'—'},dep:['cons']},
  {key:'tokC',label:'Tokens no prompt (média)',get:P=>{const h=rodada(P);return h.length?String(Math.round(tokMed(h))):'—'},dep:['cons']},
  {key:'nch',label:'Chunks no índice',get:P=>P.s.cache?String(P.s.cache.chunks.length):'—',dep:['cons']},
  {key:'inc',label:'Incompletas ou ambíguas',tone:'mid'},
  {key:'velha',label:'Versão antiga no prompt',tone:'fail'},
  {key:'cons',label:'Consultas'}],
 windows:[{key:'q',label:'Últimas consultas (1 rodada = 6 perguntas)',size:6}],
 legend:[['ok','resposta inteira no prompt'],['mid','incompleta, ambígua ou cortada pelo orçamento'],['fail','não chegou ou versão antiga no prompt'],['mute','etapa desligada']],
 configNome:'chunking.yml (simulação)',
 init(){return {i:0,hist:[],ult:null,cache:null,ingerir:true}},
 tick(P){chunksDe(P);
  if(P.s.ingerir){P.s.ingerir=false;const c=P.cfg;P.send('doc','chunker','ok',()=>P.send('chunker','cab',c.estrategia===0?'mid':'ok',()=>P.send('cab','idx',c.cab?'ok':'mid')))}
  P.every('q',1.2,()=>consulta(P))},
 paint(P){const c=P.cfg,u=P.s.ult,q=u?QID[u.q]:null,ch=P.s.cache?P.s.cache.chunks:[];
  P.node('doc',{st:'on',sub:c.filtro?'v2 (+v1 fora)':'v1 + v2'});
  P.node('chunker',{st:c.estrategia===0&&c.ov===0?'mid':'on',sub:['fixo','recursivo','estrutura','semântico'][c.estrategia]+' '+c.tam});
  P.node('cab',{st:c.cab?'on':'off',sub:c.cab?'+'+CAB+' tk/chunk':'desligado'});
  P.node('idx',{st:'on',sub:ch.length+' chunks'});
  P.node('busca',{st:'on',sub:q?q.id+' · '+q.curto:'6 perguntas'});
  P.node('filtro',{st:c.filtro?'on':'alert',sub:c.filtro?'versão = 2':'sem filtro'});
  P.node('topk',{st:'on',sub:'k = '+c.topk});
  P.node('pai',{st:c.pai?'on':'off',sub:c.pai?'entrega seção':'desligado'});
  P.node('prompt',{st:!u?'idle':u.fora?'mid':'on',sub:u?u.tokens+' tk'+(u.fora?' (−'+u.fora+')':''):'orç. '+ORC});
  P.node('aval',{st:!u?'idle':u.tone==='ok'?'on':u.tone==='mid'?'mid':'alert',sub:!u?'—':u.tone==='ok'?'inteira':u.velho?'versão velha':u.tone==='mid'?(u.motivo.startsWith('amb')?'ambígua':'incompleta'):'faltou'})},
 configText(c){const L=['# chunking.yml (simulação didática; documento fictício, tokens ilustrativos)','ingestao:'];
  L.push('  estrategia: '+['tamanho-fixo','recursivo   # seção → parágrafo → frase → tokens','estrutura   # títulos, código atômico, tabela com cabeçalho repetido','semantico   # quebra quando a similaridade entre frases cai'][c.estrategia]);
  L.push('  tamanho_max: '+c.tam+'   # tokens');
  if(c.estrategia<2)L.push('  sobreposicao: '+c.ov+'   # tokens repetidos entre chunks vizinhos');
  if(c.estrategia===3)L.push('  limiar_similaridade: '+c.lim);
  L.push('  cabecalho_contextual: '+(c.cab?'"{documento} v{versao} › {seção}"   # +'+CAB+' tokens, entra no embedding':'false'));
  L.push('  metadados: [documento, versao, secao, ordem]');
  L.push('  parent_document: '+(c.pai?'true   # filhos indexados, seção inteira guardada à parte':'false'));
  L.push('consulta:');
  L.push('  top_k: '+c.topk);
  L.push('  filtro: '+(c.filtro?'{ versao: 2 }   # aplicado na busca':'nenhum'));
  L.push('  entrega: '+(c.pai?'pais (seções), sem repetir':'os próprios chunks'));
  L.push('  orcamento_contexto: '+ORC+'   # tokens; item que não cabe fica de fora');
  L.push('avaliacao: 6 perguntas; gabarito = trechos do documento (não ids de chunk)');
  return L.join('\n')},
 leitura(P){const u=P.s.ult,c=P.cfg;if(!u)return 'Aguardando a primeira consulta…';const q=QID[u.q];
  const t=[`<b>${q.id}</b> “${q.txt}” (${q.tipo}).`];
  t.push(`Top-${c.topk}: ${u.top.map(x=>x.nome+' ('+f2(x.s)+')').join('; ')}.`);
  if(c.pai)t.push(`Entregue: ${u.usados.join('; ')||'nada'}.`);
  t.push(`Prompt: <b>${u.tokens} tokens</b>${u.fora?`, ${u.fora} item(ns) fora do orçamento de ${ORC}`:''} → <b>${u.motivo}</b>.`);
  const h=rodada(P);t.push(`Rodada atual (${h.length}/6): recall <b>${pctS(recall(h))}</b>, média de <b>${Math.round(tokMed(h))} tokens</b> por pergunta. ⚠ = v1, ✂ = chunk com trecho cortado.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_FIXO=`def janelas(tokens, tam, sobrep):
    assert 0 <= sobrep < tam
    passo = tam - sobrep
    out = []
    for ini in range(0, len(tokens), passo):
        out.append(tokens[ini:ini + tam])
        if ini + tam >= len(tokens):
            break
    return out

j = janelas(list(range(10_000)), 500, 100)
print(len(j), sum(len(x) for x in j))   # 25 12400`;
const CODE_REC=`SEPARADORES = ["\\n## ", "\\n\\n", "\\n", ". ", " "]

def recursivo(texto, tam, seps=SEPARADORES):
    if len(texto) <= tam:
        return [texto]
    if not seps:                          # último recurso: corte cego
        return [texto[i:i + tam] for i in range(0, len(texto), tam)]
    sep, resto = seps[0], seps[1:]
    partes = texto.split(sep)
    if len(partes) == 1:
        return recursivo(texto, tam, resto)
    pedacos = [partes[0]] + [sep + p for p in partes[1:]]  # o separador abre o pedaço seguinte
    out, atual = [], ""
    for p in pedacos:
        if len(atual) + len(p) <= tam:    # junta vizinhos enquanto couber
            atual += p
            continue
        if atual:
            out.append(atual)
        if len(p) <= tam:
            atual = p
        else:                             # pedaço grande: desce um separador
            out.extend(recursivo(p, tam, resto))
            atual = ""
    if atual:
        out.append(atual)
    return out
# (conta caracteres; troque len por um contador de tokens se precisar)`;
const CODE_SEM=`import math

def cos(a, b):
    return sum(x * y for x, y in zip(a, b)) / (math.hypot(*a) * math.hypot(*b))

def quebras_semanticas(frases, embed, limiar):
    # embed(frase) -> lista de floats: o seu modelo de embeddings
    vets = [embed(f) for f in frases]
    grupos, atual = [], [frases[0]]
    for i in range(1, len(frases)):
        if cos(vets[i - 1], vets[i]) < limiar:   # o assunto mudou
            grupos.append(atual)
            atual = []
        atual.append(frases[i])
    grupos.append(atual)
    return grupos`;
const CODE_CAB=`def com_cabecalho(texto, titulo, caminho):
    return f"{titulo} › {' › '.join(caminho)}\\n\\n{texto}"

print(com_cabecalho("Os logs ficam guardados por 90 dias.",
                    "Guia Vela v2", ["Planos", "Pro"]))
# Guia Vela v2 › Planos › Pro
#
# Os logs ficam guardados por 90 dias.`;
const CODE_PAI=`# PSEUDOCÓDIGO (os nomes não são de uma biblioteca específica)
# indexação
for secao in secoes(documento):
    pai_id = guardar_pai(secao)                 # texto inteiro, fora do índice vetorial
    for filho in dividir(secao, tam=100):
        indice.adicionar(vetor(filho),
                         meta={"pai": pai_id, "versao": documento.versao})

# consulta
filhos = indice.buscar(vetor(pergunta), k=3, filtro={"versao": 2})
pais = list(dict.fromkeys(f.meta["pai"] for f in filhos))   # sem repetir, na ordem
contexto = [carregar_pai(p) for p in pais]`;
const CODE_EVAL=`def recall_resposta(perguntas, buscar, k):
    """Fração das perguntas cujo trecho-resposta chegou INTEIRO ao contexto.
    O gabarito são trechos do documento, não ids de chunk:
    assim a mesma avaliação compara estratégias de corte diferentes."""
    ok = 0
    for p in perguntas:
        contexto = "\\n".join(buscar(p["texto"], k))
        if all(t in contexto for t in p["trechos"]):
            ok += 1
    return ok / len(perguntas)`;

const CON=[
 ['Tamanho fixo','Janelas de N tokens (ou caracteres), andando de N − sobreposição em N − sobreposição.','Simples, previsível e independente de formato. Ignora frases, seções, código e tabelas: o corte cai onde cair. A sobreposição reduz o risco de partir a resposta, ao custo de repetir texto no índice.','Fatiar um pão sem olhar onde está o recheio.'],
 ['Recursivo por separadores','Tenta cortar pelo separador mais forte (seção, parágrafo, linha, frase) e só desce para o próximo quando o pedaço ainda passa do tamanho; junta pedaços vizinhos enquanto couberem.','Respeita a forma do texto na maior parte das vezes. Mas um bloco grande (código, tabela) que passa do tamanho cai nos separadores fracos e é partido. Por padrão, pedaços pequenos de seções diferentes podem acabar no mesmo chunk.','Cortar primeiro nos capítulos, depois nos parágrafos, só em último caso no meio da frase.'],
 ['Por estrutura','Usa a estrutura que o documento já declara: títulos (Markdown, HTML, PDF com marcação), blocos de código, tabelas, itens de lista, artigos de norma.','Precisa de um parser por formato. Regras típicas: não cruzar seção, manter código atômico, dividir tabela em blocos repetindo o cabeçalho, levar o caminho de títulos para os metadados. Só funciona se a estrutura existir e estiver correta.','Seguir o sumário do livro.'],
 ['Semântico','Calcula embeddings de frases vizinhas e quebra onde a similaridade cai (mudança de assunto).','Acha fronteiras que o documento não marcou. Custa embeddings na ingestão, depende de um limiar difícil de calibrar e não sabe nada de código ou tabela: limiar alto picota listas e tabelas; baixo junta assuntos diferentes.','Cortar a gravação de uma reunião quando muda a pauta.'],
 ['Parent-document (small-to-big)','Indexa pedaços pequenos (filhos) para a busca e entrega ao modelo o pedaço maior a que pertencem (pai: seção, página, janela ao redor).','Separa duas decisões que o chunk único mistura: o que é bom para achar (pequeno, focado) e o que é bom para responder (grande, completo). Custa mais tokens no prompt e um segundo armazenamento.','Achar a frase pelo índice remissivo e ler a página inteira.'],
 ['Contexto acrescentado','Prefixar cada chunk com informação do documento: título, versão, caminho de seções ou um resumo gerado por LLM que situa o trecho.','“Os logs ficam guardados por 90 dias” não diz de qual plano. Com “Guia Vela v2 › Planos › Pro” no texto, o embedding e o modelo sabem. Cabeçalho determinístico é barato; resumo por LLM custa uma chamada por chunk na ingestão.','Etiqueta na pasta antes de arquivar a folha.'],
 ['Metadados para filtro','Campos guardados ao lado do vetor (documento, versão, seção, idioma, tenant, data) usados para restringir a busca.','Resolve o que similaridade não resolve: duas versões do mesmo texto são quase idênticas no espaço vetorial. Filtro é regra; ranking é palpite.','Separar a gaveta do ano antes de procurar.'],
 ['Recall do retrieval (por trecho)','Fração das perguntas cujo trecho-resposta chegou inteiro ao contexto.','Para comparar estratégias de corte, o gabarito precisa ser o trecho do documento, não o id do chunk: ids mudam a cada estratégia. Meça também os tokens que vão ao prompt: recall igual com metade dos tokens é melhor.','Conferir se a página certa estava na pasta entregue ao advogado.']];

window.TEMA={
id:'ia-chunking-avancado',titulo:'Chunking avançado: estrutura, semântica, small-to-big e contexto',curto:'Chunking avançado',alvo:4,
premissa:'Nível assumido: dev que já fez os labs RAG ponta a ponta (chunk por estrutura × tamanho fixo, citação) e Embeddings. Aqui o recorte é só o corte e o enriquecimento dos trechos: sobreposição, recursivo, estrutura (código e tabela), semântico, parent-document, cabeçalho contextual, metadados e como medir. O documento (Guia da plataforma Vela, v1 e v2), as 6 perguntas e todas as contagens de tokens são fictícios e ilustrativos. A “relevância” do palco é uma regra explícita (densidade do assunto no chunk + presença do contexto pedido), não um modelo de embeddings: serve para mostrar causa e efeito, não para prever números do seu sistema.',
palco,
inicio:{titulo:'O corte decide o que a busca consegue achar',
 lead:'No lab RAG você viu que cortar por estrutura bate o tamanho fixo. Aqui o problema fica mais fino: o bloco de código partido no meio, a linha da tabela sem o cabeçalho, “90 dias” sem dizer de qual plano, a lista cujos itens não mencionam o assunto, a versão antiga quase idêntica à nova. Cada um tem uma técnica: sobreposição, corte recursivo, por estrutura, semântico, parent-document, cabeçalho contextual e filtro de metadados. E nenhuma vale sem uma medida: recall do trecho-resposta e tokens gastos por pergunta.',
 pontos:[['Por que existe','O embedding e o modelo só enxergam o chunk. Se o corte separa a resposta do que lhe dá sentido (cabeçalho da tabela, nome do plano, primeira frase da lista), a busca falha em silêncio: devolve algo parecido, com score alto.'],
  ['O que você vai treinar','Prever onde cada estratégia corta errado, calcular o custo da sobreposição, separar “pedaço para achar” de “pedaço para responder”, decidir entre cabeçalho e filtro e provar a escolha com recall e tokens.'],
  ['A propriedade a preservar','Para cada pergunta, o trecho-resposta inteiro, da versão vigente e com o contexto que o identifica, chega ao prompt dentro do orçamento de tokens.'],
  ['O que não é','Não repete o pipeline de RAG nem citação (lab RAG), nem embeddings e HNSW (lab Embeddings), nem fusão de buscas (lab Busca híbrida), nem reranking (lab Reranking), nem grafo de entidades (lab GraphRAG).'],
  ['O palco','Em cima, a ingestão: Documento → Chunker → Cabeçalho → Índice. No meio, da direita para a esquerda, a consulta: Busca → Filtro → Top-k → Pai. Embaixo, o Prompt (com orçamento de 600 tokens ilustrativos) e a Avaliação, que confere se o trecho-resposta chegou inteiro.']]},
labIntro:'Mexa nos controles: troque a estratégia, o tamanho, a sobreposição e o limiar; ligue e desligue cabeçalho, parent-document e filtro. As 6 perguntas rodam em ciclo; os contadores medem a rodada da configuração atual. Abaixo, a bancada mostra os chunks gerados e o ranking de cada pergunta.',

context:[
 {titulo:'Janela fixa: o código partido',cfg:{estrategia:0,tam:200,ov:0},texto:'Guia fictício com planos, webhooks, tabela de limites, incidentes e reembolso. Janelas de 200 tokens, sem sobreposição. A fronteira cai no meio do bloco de configuração do webhook: a busca acha o trecho, mas a resposta chega pela metade.',olhe:'a Avaliação violeta em “webhook” e o ✂ na leitura.',foco:['chunker','aval']},
 {titulo:'Sobreposição: conserta, e cobra',cfg:{estrategia:0,tam:200,ov:50},texto:'Com 50 tokens repetidos entre janelas vizinhas, o bloco cabe inteiro numa delas. O recall vai a 100%. Mas o índice tem mais chunks e cada pergunta leva centenas de tokens ao prompt.',olhe:'Recall em 100% e a média de tokens no prompt, que fica alta.',foco:['chunker','prompt']},
 {titulo:'Por estrutura, com cabeçalho e filtro',cfg:{},texto:'Seções nunca se misturam, o código é atômico, a tabela vira blocos com o cabeçalho repetido, cada chunk leva “Guia Vela v2 › seção” no texto e a busca só vê a versão 2. Mesmo recall, bem menos tokens.',olhe:'Recall 100% com a média de tokens bem abaixo da janela fixa.',foco:['chunker','cab','filtro']},
 {titulo:'Sem cabeçalho: “90 dias” de quem?',cfg:{cab:false},texto:'O corte por estrutura tira o título do texto (ele vai para o metadado). “Os logs ficam guardados por 90 dias” e “… 30 dias” ficam iguais para a busca. Os dois chegam ao prompt e nada diz qual é o Pro.',olhe:'a pergunta q1 em violeta (ambígua).',foco:['cab','aval']},
 {titulo:'Sem filtro: a versão antiga volta',cfg:{filtro:false},texto:'A v1 do guia ainda está no índice. O trecho “60 dias” e o webhook com token fixo são quase iguais aos vigentes e entram no top-k. O modelo recebe duas respostas contraditórias.',olhe:'o contador “Versão antiga no prompt” e o Filtro em alerta.',foco:['filtro','aval']},
 {titulo:'Chunks minúsculos e o pai',cfg:{tam:30},texto:'Chunks de 30 tokens são ótimos para achar uma frase. Mas os itens “Primeira: cobrança em duplicidade…” não falam de reembolso, e a pergunta sobre as situações de reembolso só acha frases vizinhas. Ligue o parent-document: busca pelo filho, entrega a seção.',olhe:'q5 em vermelho; depois ligue “Parent-document” e veja voltar.',foco:['topk','pai']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../rag/">RAG ponta a ponta</a> (chunk por estrutura × tamanho fixo, cabeçalho “referência — dispositivo”, ingestão idempotente) e <a href="../embeddings/">Embeddings</a> (vetor, cosseno, filtro por metadados). <b>Ao lado:</b> <a href="../ia-busca-hibrida/">Busca híbrida</a> (fusão de rankings), <a href="../ia-reranking/">Reranking</a>, <a href="../ia-graphrag/">GraphRAG</a> e <a href="../evals/">Evals</a> (conjunto de avaliação com mais rigor). <b>Este lab não ensina</b> extração de PDF, fusão de buscas, reranker nem geração. <b>Propriedade a preservar:</b> o trecho-resposta inteiro, vigente e identificável chega ao prompt dentro do orçamento.</p>'],
  ['As contas da sobreposição (ilustrativas)','<p>Documento de 10.000 tokens, janela de 500, sobreposição de 100. O passo é 500 − 100 = 400. As janelas começam em 0, 400, …, 9.600: <b>25 chunks</b>. As 24 primeiras têm 500 tokens e a última, de 9.600 a 10.000, tem 400: <b>12.400 tokens indexados</b>, 24% a mais que o documento. Sem sobreposição: 20 chunks e 10.000 tokens.</p><p>Regra de bolso: o volume indexado cresce perto de tam / (tam − sobreposição) = 500 / 400 = 1,25. Com sobreposição de 250 (metade), seriam 39 janelas e 19.500 tokens: quase o dobro.</p><p><b>O que a sobreposição garante:</b> qualquer trecho contínuo de até <i>sobreposição</i> tokens cabe inteiro em alguma janela. Trechos maiores podem caber ou não, conforme o alinhamento: é sorte, não garantia. No palco, a resposta do webhook tem 152 tokens e cabe inteira com 40 de sobreposição porque a fronteira caiu num lugar favorável.</p>'],
  ['O custo do contexto acrescentado (ilustrativo)','<p>Um cabeçalho de 10 tokens em 25 chunks soma 250 tokens ao índice (2,5% de um documento de 10.000) e 10 tokens por chunk no prompt. Barato e determinístico.</p><p>Gerar um resumo por chunk com um LLM (a técnica que a Anthropic descreveu em 2024 como <i>Contextual Retrieval</i>: um texto curto que situa o trecho no documento, prefixado antes de gerar o embedding e o índice lexical) custa uma chamada por chunk na ingestão, com o documento inteiro no prompt de cada uma. Cache de prompt (veja o lab <a href="../ia-prompt-caching/">Prompt caching</a>) reduz o custo de repetir o mesmo documento. Meça se o ganho de recall paga a ingestão mais cara.</p>'],
  ['Parent-document: as contas do prompt (ilustrativas)','<p>Filhos de 100 tokens, k = 3: 300 tokens no prompt. Se cada filho pertence a uma seção de 800 tokens e as três seções são diferentes: 2.400 tokens. Se dois filhos são da mesma seção, a deduplicação entrega 2 pais: 1.600. Small-to-big compra completude com tokens; por isso costuma vir com teto (orçamento) e deduplicação de pais.</p><p>Variações: pai = seção; pai = janela de N frases em volta do filho (sentence window); pai = página. A escolha segue a unidade que responde as perguntas.</p>'],
  ['O que muda a avaliação','<p>Ao trocar a estratégia de corte, os chunks mudam e os ids também. Um gabarito do tipo “a resposta é o chunk 17” não sobrevive. Rotule o <b>trecho</b> do documento (frase, linha da tabela, bloco) e confira se ele chegou inteiro ao contexto. Some duas medidas: <b>recall do trecho-resposta</b> no k que vai ao prompt e <b>tokens por pergunta</b>. Separe por tipo de pergunta (tabela, código, lista, contexto, versão): a média esconde a família que falha.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto + presets de janela fixa e recursivo: anote qual pergunta quebra e por quê.</li><li>Passos “Estratégias de corte” + bancada do Lab: olhe os chunks gerados.</li><li>Passos “Enriquecer, filtrar e medir” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não dividir (documento inteiro)','Documentos curtos (FAQ de um parágrafo, ficha de produto) que cabem com folga no orçamento de contexto.','Documentos longos ou com vários assuntos: o vetor de um texto inteiro mistura tudo.','Zero risco de corte; vetor diluído e prompt caro quando o texto cresce.'],
   ['Tamanho fixo + sobreposição','Texto corrido sem estrutura confiável (transcrição, OCR ruim); primeira versão para ter uma linha de base.','Código, tabelas, listas e documentos com seções que mudam o sentido do trecho.','Trivial de implementar; corta onde cair, e a sobreposição infla índice e prompt (≈ tam / (tam − sobreposição)).'],
   ['Recursivo por separadores','Texto com parágrafos e títulos, sem parser dedicado; bom padrão genérico.','Blocos atômicos maiores que o tamanho (código, tabela): caem no separador fraco e são partidos.','Respeita a forma na maioria dos casos sem parser; não sabe que um bloco não pode ser partido.'],
   ['Por estrutura','Markdown, HTML, documentação técnica, normas, contratos: a estrutura existe e é confiável.','PDF sem marcação, texto corrido, estrutura inconsistente entre documentos.','Cortes com sentido e citáveis; exige um parser por formato e testes contra documentos reais.'],
   ['Semântico','Texto longo sem marcação que muda de assunto (atas, transcrições, relatórios corridos).','Documentos já estruturados; código e tabelas; quando não há conjunto de avaliação para calibrar o limiar.','Acha fronteiras não marcadas; custa embeddings por frase na ingestão e o limiar errado picota ou junta demais.'],
   ['Parent-document (small-to-big)','Perguntas que acham uma frase mas precisam do entorno (listas, procedimentos, tabelas); prompt com folga.','Orçamento de contexto apertado; seções enormes; perguntas de fato simples.','Busca precisa e resposta completa; mais tokens por pergunta e um armazenamento a mais.'],
   ['Cabeçalho / contexto acrescentado','Trechos que só fazem sentido com o título (plano, versão, produto, cláusula); documentos parecidos entre si.','Trechos autocontidos; quando o resumo por LLM custaria mais que o ganho medido.','Embedding sabe de onde é o trecho; tokens extras por chunk e, no caso do LLM, custo de ingestão.'],
   ['Metadados + filtro','Versões, tenants, idiomas, datas de vigência: regras, não preferências.','Usar filtro para corrigir relevância (o que é ranking ruim não é regra).','Exclusão garantida; precisa de metadado correto na ingestão e de suporte eficiente a filtro no índice.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Resposta partida em silêncio','<p><b>Como acontece:</b> a fronteira do chunk cai no meio do bloco de código ou separa a linha da tabela do cabeçalho. <b>Impacto:</b> a busca devolve o trecho certo, o modelo completa o resto com palpite. <b>Detecção:</b> recall por trecho-resposta (não por documento) e amostras de chunks com corte marcado. <b>Recuperação:</b> estrutura (código atômico, cabeçalho repetido), sobreposição maior ou parent-document; reindexar.</p>'],
   ['Contexto perdido','<p><b>Como acontece:</b> o título vai para o metadado e não entra no texto que vira vetor; “90 dias” do Pro e “30 dias” do Básico ficam iguais. <b>Detecção:</b> perguntas que dependem do título (plano, produto, versão) com respostas trocadas. <b>Recuperação:</b> cabeçalho contextual no texto do chunk ou entregar o pai, que contém o título.</p>'],
   ['Versão antiga competindo','<p><b>Como acontece:</b> a reindexação colocou a v2 sem apagar a v1, ou as duas são mantidas de propósito. Textos quase idênticos empatam na similaridade. <b>Recuperação:</b> metadado de versão/vigência na ingestão e filtro na busca; ingestão idempotente que remove sobras (lab RAG).</p>'],
   ['Custo de reindexação','<p>Trocar a estratégia de corte reprocessa e reembeda tudo: custo de embeddings, janela de inconsistência se a troca não for atômica e avaliação refeita. Versione a estratégia nos metadados (ex.: <code>estrategia=estrutura-v3</code>) e troque com índice novo ao lado do antigo.</p>'],
   ['Explosão de tokens','<p>Sobreposição alta, parent-document com seções enormes e cabeçalhos longos somam. O recall sobe e o prompt estoura o orçamento: o item que não cabe sai e o recall cai de novo. Meça tokens por pergunta junto com o recall.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e escolha a abordagem que melhor preserva a propriedade: trecho-resposta inteiro, vigente e identificável no prompt.',itens:[
   ['Documentação em Markdown com muitos blocos de código e tabelas de parâmetros.','Por estrutura','Código atômico e tabela com cabeçalho repetido; a estrutura existe e é confiável.'],
   ['Transcrições de reuniões de 2 horas, sem títulos, que mudam de pauta várias vezes.','Semântico (ou recursivo como linha de base)','Não há estrutura para seguir; quebra por mudança de assunto, calibrando o limiar com perguntas reais.'],
   ['Manual de políticas em que as perguntas acham uma frase, mas a resposta é a lista inteira de condições.','Parent-document','Filho pequeno para achar, seção inteira para responder, se o orçamento comportar.'],
   ['Base com contratos de 40 clientes quase iguais, mudando nome e valores.','Cabeçalho contextual + filtro por cliente','Cabeçalho distingue no embedding; o filtro garante que o contrato de outro cliente nunca entre.'],
   ['FAQ com 30 respostas de duas linhas cada.','Não dividir além da própria resposta','Cada resposta já é a unidade; dividir mais só cria fragmentos.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Perguntas do palco e o que cada uma testa',head:['Pergunta','Tipo','Trecho-resposta (gabarito)'],rows:QS.map(q=>['“'+q.txt+'”',q.tipo,q.ans.map(id=>UID[id].txt).join(' ')]),nota:'Documento fictício. O guia tem ainda distratores: o Plano Básico (“30 dias”, “não gera reembolso proporcional”), notificações por e-mail (“avisos ao cliente”, “comprovante de reembolso”) e a v1 obsoleta (“60 dias”, token fixo no webhook).'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Chunking por estrutura × cabeçalho contextual','Estrutura decide onde cortar. Cabeçalho decide o que vai junto no texto. Dá para cortar por estrutura e ainda perder o título (se ele só for para o metadado).'],
  ['Metadado × texto do chunk','Metadado filtra, mas não entra no embedding (a não ser que você o escreva no texto). Para a busca “entender” o contexto, ele precisa estar no texto indexado.'],
  ['Sobreposição × parent-document','Sobreposição repete bordas para não partir trechos curtos. Parent-document entrega a unidade inteira. Uma não substitui a outra.'],
  ['Recall do retrieval × recall do índice ANN','Aqui: o trecho-resposta chegou ao prompt? No lab Embeddings: a busca aproximada achou os mesmos vizinhos da exata?']]}],

passosCfg:{},
passos:[
 {titulo:'Estratégias de corte',intro:'Da janela cega ao corte que respeita o documento.',passos:fl([
  ['Janela fixa e sobreposição','Andar de (tam − sobreposição) em (tam − sobreposição). Conta exata para 10.000 tokens, janela de 500 e sobreposição de 100: 25 janelas, 12.400 tokens.',CODE_FIXO],
  ['Recursivo por separadores','Tenta o separador mais forte; só desce quando o pedaço ainda é grande. Junta vizinhos enquanto couber. Um bloco de código maior que o tamanho cai até a linha e é partido.',CODE_REC],
  ['Por estrutura','Parser por formato: título abre seção, código é atômico, tabela vira blocos com o cabeçalho repetido, item de lista fica com a frase que o introduz. O caminho de títulos vai para os metadados.',null],
  ['Semântico','Embedding por frase; quebra onde a similaridade entre vizinhas cai abaixo do limiar. O <code>embed</code> é o seu modelo; o resto roda como está.',CODE_SEM],
  ['O que a ingestão grava','Para cada chunk: texto (com ou sem cabeçalho), vetor e metadados: documento, versão, seção, ordem, estratégia. Os metadados permitem filtrar e reindexar sem sobras.',null]],
  [{foco:['doc','chunker'],caminho:['doc','chunker'],cfg:{estrategia:0,tam:200,ov:0}},{foco:['chunker'],cfg:{estrategia:1,tam:100}},{foco:['chunker'],cfg:{estrategia:2}},{foco:['chunker'],cfg:{estrategia:3}},{foco:['cab','idx'],caminho:['chunker','cab','idx']}])},
 {titulo:'Enriquecer, filtrar e medir',intro:'Depois do corte: o que vai junto no texto, o que filtra e o que entra no prompt.',passos:fl([
  ['Cabeçalho contextual','Prefixe o caminho do documento no texto que vira vetor. Barato, determinístico e resolve trechos que dependem do título.',CODE_CAB],
  ['Filtro de metadado','A versão vigente é regra: o filtro entra na busca, não depois dela. Textos quase iguais de versões diferentes empatam na similaridade.',null],
  ['Top-k','Os k chunks mais relevantes. Mais k aumenta a chance de a resposta vir, mas também o ruído e os tokens.',null],
  ['Parent-document (small-to-big)','Busca pelos filhos, entrega os pais sem repetir. Atenção ao orçamento.',CODE_PAI],
  ['Medir: recall do trecho-resposta e tokens','Gabarito por trecho do documento, não por id de chunk. Compare estratégias no mesmo conjunto e olhe os tokens por pergunta.',CODE_EVAL]],
  [{foco:['cab'],caminho:['chunker','cab','idx']},{foco:['filtro'],caminho:['busca','filtro'],tipo:'mid'},{foco:['topk'],caminho:['filtro','topk']},{foco:['pai','prompt'],caminho:['topk','pai','prompt'],cfg:{tam:30,pai:true}},{foco:['aval'],caminho:['prompt','aval']}])}],

cenarios:[
 Q('Por estrutura, cabeçalho e filtro ligados, k = 3. Depois de uma rodada, o que os contadores mostram?',['Recall 100% e algumas centenas de tokens por pergunta','Recall 100% com menos de 200 tokens por pergunta em média','Recall 83%: a tabela falha','Recall 67%: a versão antiga entra'],1,
  'Cada pergunta acha a seção certa e o chunk carrega só o que precisa. Compare depois com a janela fixa com sobreposição: o mesmo recall custa mais que o dobro de tokens.',
  {titulo:'Caminho feliz',situacao:'Configuração padrão do palco.',skill:'medir',setup:{},rotulo:'estrutura + cabeçalho + filtro',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const h=rodada(P);return `Recall ${pctS(recall(h))}, média de ${Math.round(tokMed(h))} tokens por pergunta.`},
   erros:['Olhar só o recall e ignorar o custo em tokens.','Achar que um recall de 100% em 6 perguntas prova algo para produção.']}),
 Q('Janela fixa de 200 tokens, sem sobreposição. Qual pergunta chega pela metade?',['A do plano Pro (contexto)','A do webhook: o bloco de código é partido','A da porta do agente','Nenhuma'],1,
  'A fronteira das janelas cai dentro do bloco de configuração (110 tokens). O chunk certo é achado, mas só com parte do código.',
  {titulo:'Corte cego',situacao:'Tamanho fixo de 200, sobreposição 0.',skill:'janela',setup:{estrategia:0,tam:200,ov:0},rotulo:'fixo 200, sem sobreposição',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const h=rodada(P);return `Não inteiras: ${h.filter(r=>r.tone!=='ok').map(r=>r.q+' ('+r.motivo+')').join(', ')||'nenhuma'}.`},
   erros:['Achar que aumentar o tamanho sempre resolve (o corte só muda de lugar).','Confiar que “o chunk certo foi achado” significa “a resposta chegou”.']}),
 Q('Recursivo com tamanho 100. O que acontece com a pergunta do webhook?',['Fica inteira: o recursivo respeita blocos','Fica incompleta: o bloco de 110 tokens é maior que 100 e cai no separador fraco','Some do top-k','Fica ambígua'],1,
  'O recursivo só sabe de separadores. Um bloco maior que o tamanho é quebrado nos separadores menores (linha, frase, espaço). Saber que código é atômico é regra de estrutura.',
  {titulo:'Bloco maior que o tamanho',situacao:'Recursivo, tamanho 100.',skill:'estrutura',setup:{estrategia:1,tam:100},rotulo:'recursivo 100',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const r=rodada(P).find(x=>x.q==='q2');return r?`Webhook: ${r.motivo}.`:'—'},
   erros:['Achar que “recursivo” e “por estrutura” são a mesma coisa.','Resolver subindo o tamanho para todo o corpus por causa de um bloco.']}),
 Q('Semântico com limiar 0,70. O que acontece com “Em quais situações cabe reembolso?”',['Fica inteira','Fica incompleta: os itens da lista se separam da frase que os introduz','Some por causa do filtro','A versão antiga entra'],1,
  '“O reembolso pode ser pedido em três situações” e “Primeira: cobrança em duplicidade” têm assuntos só parcialmente em comum. Com limiar alto, qualquer queda vira quebra: a lista é picotada.',
  {titulo:'Limiar alto demais',situacao:'Semântico, limiar 0,70.',skill:'semantico',setup:{estrategia:3,lim:.7},antes:{estrategia:3,lim:.5},rotulo:'semântico 0,70',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const r=rodada(P).find(x=>x.q==='q5');return r?`Reembolso: ${r.motivo}. Chunks no índice: ${P.s.cache.chunks.length}.`:'—'},
   erros:['Achar que limiar alto significa “mais preciso” sem custo.','Calibrar o limiar sem perguntas de avaliação.']}),
 Q('Por estrutura com chunks de 30 tokens. O que chega ao prompt para a pergunta do reembolso?',['A lista inteira','Frases vizinhas que falam de reembolso, mas não as situações','Nada','A seção inteira'],1,
  'Os itens “Primeira: …”, “Segunda: …” não contêm a palavra reembolso. O top-3 é tomado por frases que contêm: o pedido no painel, “não gera reembolso proporcional”, “comprovante de reembolso”.',
  {titulo:'Pequeno demais para responder',situacao:'Estrutura, tamanho 30, sem parent-document.',skill:'pai',setup:{tam:30},rotulo:'estrutura 30',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const r=rodada(P).find(x=>x.q==='q5');return r?`Reembolso: ${r.motivo}. Top-${P.cfg.topk}: ${r.top.map(x=>x.nome).join('; ')}.`:'—'},
   erros:['Achar que chunk pequeno é sempre mais preciso.','Resolver aumentando o k até a lista inteira caber por acaso.']}),
 Q('Sem cabeçalho contextual, mas com k = 5. Mais chunks resolvem a pergunta do plano Pro?',['Sim: com 5 chunks a resposta certa chega','Não: “90 dias” chega, mas nada no prompt diz que é do Pro','Sim, porque o filtro está ligado','Não: a resposta some'],1,
  'O problema não é achar: “90 dias” e “30 dias” chegam juntos. Falta o que os identifica. Mais k só traz mais texto sem título.',
  {titulo:'Contexto perdido',situacao:'Estrutura, sem cabeçalho, k = 5.',skill:'contexto',setup:{cab:false,topk:5},rotulo:'sem cabeçalho, k = 5',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const r=rodada(P).find(x=>x.q==='q1');return r?`Plano Pro: ${r.motivo}; ${r.tokens} tokens no prompt.`:'—'},
   erros:['Tratar falta de contexto como falta de recall.','Achar que o título no metadado entra no embedding.']}),
 Q('Filtro de versão desligado. O que acontece com as perguntas do plano Pro e do webhook?',['Nada: a v2 é mais recente e ganha','A v1 entra no top-k com “60 dias” e “token fixo”: o prompt fica contraditório','Erro na busca','Só cai o recall da tabela'],1,
  'Textos quase idênticos empatam. A similaridade não sabe o que é vigente; só o metadado sabe.',
  {titulo:'Versão antiga',situacao:'Sem filtro de metadado.',skill:'metadados',setup:{filtro:false},rotulo:'sem filtro',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>`Consultas com versão antiga no prompt: ${rodada(P).filter(r=>r.velho).length} de 6.`,
   erros:['Confiar que o ranking “naturalmente” prefere o texto novo.','Corrigir apagando a v1 à mão sem ingestão idempotente.']}),
 Q('Janela fixa de 400 tokens, k = 3, orçamento de 600. Por que a tabela de limites falha?',['O chunk não tem a linha','Os chunks de 400 não cabem dois no orçamento: o que tem o cabeçalho da tabela fica de fora','O filtro removeu a tabela','A linha está duplicada'],1,
  'A tabela ficou partida entre duas janelas: o cabeçalho numa, a linha /relatorios na outra. Os dois chunks são recuperados, mas só um cabe nos 600 tokens. Chunk grande custa orçamento.',
  {titulo:'Chunk gigante e orçamento',situacao:'Tamanho fixo de 400.',skill:'medir',setup:{estrategia:0,tam:400},rotulo:'fixo 400',
   ate:P=>rodada(P).length>=6,tempo:14,resultado:P=>{const r=rodada(P).find(x=>x.q==='q3');return r?`Tabela: ${r.motivo}; ${r.fora} item(ns) fora do orçamento. Média de ${Math.round(tokMed(rodada(P)))} tokens.`:'—'},
   erros:['Achar que chunk grande “sempre tem a resposta”.','Esquecer que o orçamento de contexto também corta.']})],

skills:[
 {id:'janela',nome:'Janela fixa e sobreposição: contas e limites',curto:'Sobreposição',
  main:Q('Janela fixa de 200, sem sobreposição. Qual pergunta chega incompleta?',['A do plano Pro','A do webhook (bloco de código)','A da porta do agente'],1,'A fronteira cai dentro do bloco.',
   {setup:{estrategia:0,tam:200,ov:0},rotulo:'fixo 200',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>{const r=rodada(P).find(x=>x.q==='q2');return r?`Webhook: ${r.motivo}.`:'—'}}),
  nar:Q('Janela de 500 e sobreposição de 100. De quantos em quantos tokens a janela anda?',['500','400','100'],1,'Passo = tamanho − sobreposição.'),
  devil:Q('“Então sobreposição de 50% resolve tudo.” Procede?',['Procede','Não: só garante trechos de até 50% da janela; quase dobra índice e tokens, e blocos maiores ainda podem ser partidos','Só com recursivo'],1,'Garantia: trecho contínuo de até “sobreposição” tokens cabe inteiro em alguma janela.'),
  explica:'Passo = tam − sobreposição. Para 10.000 tokens, janela 500 e sobreposição 100: 25 janelas e 12.400 tokens indexados (24% a mais). O volume cresce perto de tam / (tam − sobreposição). A garantia é só esta: trecho contínuo de até <i>sobreposição</i> tokens cabe inteiro em alguma janela; o resto depende do alinhamento.',
  reteste:Q('Documento de 10.000 tokens, janela de 500, sem sobreposição. Quantos chunks e quantos tokens indexados?',['20 e 10.000','25 e 12.400','21 e 10.500'],0,'Passo 500: 20 janelas exatas.'),
  tarefa:{texto:'O time quer manter a <b>janela fixa de 200 tokens</b> (o parser de estrutura ainda não existe). Sem trocar a estratégia nem o tamanho, faça uma <b>rodada inteira</b> com as 6 respostas inteiras no prompt.',setup:{estrategia:0,tam:200,ov:0},restricao:c=>c.estrategia===0&&c.tam===200,
   check:P=>rodadaOk(P),dica:'O que foi partido está na fronteira entre duas janelas. Como fazer uma janela “ver” o fim da anterior?',ok:'Com sobreposição suficiente, o bloco cai inteiro numa janela. Repare no custo: mais chunks no índice e mais tokens por pergunta.'}},
 {id:'estrutura',nome:'Recursivo × por estrutura: código e tabela',curto:'Estrutura',
  main:Q('Recursivo com tamanho 100. Por que o webhook chega incompleto?',['Porque o recursivo ignora parágrafos','Porque o bloco de código (110 tokens) passa do tamanho e é quebrado em separadores menores','Porque o filtro corta'],1,'Recursivo só conhece separadores.',
   {setup:{estrategia:1,tam:100},rotulo:'recursivo 100',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>{const r=rodada(P).find(x=>x.q==='q2');return r?`Webhook: ${r.motivo}.`:'—'}}),
  nar:Q('Uma tabela de 8 linhas é dividida em dois chunks. O que o segundo chunk precisa ter para a linha fazer sentido?',['O título do documento','O cabeçalho da tabela repetido','A primeira linha'],1,'Sem o cabeçalho, “| /relatorios | 10 | 60 | 300 |” não diz qual coluna é o Empresa.'),
  devil:Q('“Por estrutura então: um chunk por seção, sem limite de tamanho.” Procede?',['Procede','Não: seções enormes diluem o vetor e estouram o orçamento; estrutura define onde cortar, o tamanho ainda limita','Só para Markdown'],1,'Estrutura + teto: divide a seção grande pelos sub-blocos dela.'),
  explica:'<b>Recursivo</b>: tenta separador forte (seção, parágrafo) e só desce quando o pedaço ainda é grande; não sabe que um bloco é atômico. <b>Por estrutura</b>: parser por formato; não cruza seção, mantém código inteiro, divide tabela em blocos com o cabeçalho repetido, leva o caminho de títulos para metadados. Custo: um parser por formato e testes com documentos reais.',
  reteste:Q('Documentos em PDF digitalizado (OCR), sem títulos confiáveis. Qual tende a ser a melhor linha de base?',['Por estrutura','Recursivo por parágrafos/frases (ou semântico), medindo','Um chunk por documento'],1,'Estrutura só ajuda quando existe.'),
  tarefa:{texto:'O orçamento pede chunks de <b>no máximo 100 tokens</b>, e o recursivo está partindo o bloco de configuração do webhook. Sem parent-document e com tamanho ≤ 100, faça uma <b>rodada inteira</b> passar.',setup:{estrategia:1,tam:100},restricao:c=>c.tam<=100&&!c.pai,
   check:P=>rodadaOk(P),dica:'Qual estratégia sabe que um bloco de código não pode ser partido, mesmo passando do tamanho?',ok:'O corte por estrutura trata o código como atômico e a tabela com cabeçalho repetido: as respostas chegam inteiras sem subir o tamanho de todos os chunks.'}},
 {id:'semantico',nome:'Chunking semântico e o limiar',curto:'Semântico',
  main:Q('Semântico com limiar 0,70. Qual pergunta quebra?',['A da porta do agente','A das situações de reembolso (lista)','A do plano Pro'],1,'Itens da lista se separam da frase que os introduz.',
   {setup:{estrategia:3,lim:.7},rotulo:'semântico 0,70',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>{const r=rodada(P).find(x=>x.q==='q5');return r?`Reembolso: ${r.motivo}.`:'—'}}),
  nar:Q('No chunking semântico, quando acontece uma quebra?',['A cada N tokens','Quando a similaridade entre frases vizinhas fica abaixo do limiar','Em cada título'],1,'Queda de similaridade = mudança de assunto.'),
  devil:Q('“Semântico é sempre melhor que estrutura, porque entende o assunto.” Procede?',['Procede','Não: custa embeddings por frase, depende de calibrar o limiar e não sabe nada de código, tabela e títulos que o documento já declara','Só em inglês'],1,'Use quando a estrutura não existe.'),
  explica:'Embeddings por frase (ou janela de frases); quebra onde a similaridade entre vizinhas cai abaixo do limiar. Limiar alto: quebra em qualquer variação e picota listas e tabelas. Limiar baixo: junta assuntos diferentes. Calibre com perguntas reais e combine com teto de tamanho.',
  reteste:Q('Ata de reunião de 2 horas sem títulos, com 5 pautas. Qual estratégia tem mais a ganhar?',['Por estrutura','Semântico, com limiar calibrado','Tamanho fixo sem sobreposição'],1,'Não há estrutura declarada; o assunto muda.'),
  tarefa:{texto:'O chunker semântico está picotando a lista de reembolso. Mantendo a <b>estratégia semântica</b> e sem parent-document, faça uma <b>rodada inteira</b> passar.',setup:{estrategia:3,lim:.7},restricao:c=>c.estrategia===3&&!c.pai,
   check:P=>rodadaOk(P),dica:'O que o limiar decide? Com que facilidade ele está quebrando frases que ainda falam do mesmo assunto?',ok:'Com o limiar mais baixo, a frase que introduz a lista e os itens ficam juntos; as quebras sobram só onde o assunto muda de verdade.'}},
 {id:'pai',nome:'Parent-document (small-to-big)',curto:'Small-to-big',
  main:Q('Estrutura com chunks de 30 tokens. Por que a pergunta do reembolso falha?',['Porque a seção foi apagada','Porque os itens da lista não mencionam reembolso e perdem para frases vizinhas que mencionam','Porque o filtro corta'],1,'Pequeno é bom para achar, ruim para responder.',
   {setup:{tam:30},rotulo:'estrutura 30',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>{const r=rodada(P).find(x=>x.q==='q5');return r?`Reembolso: ${r.motivo}.`:'—'}}),
  nar:Q('No parent-document, o que é indexado e o que é entregue?',['Indexa o pai, entrega o filho','Indexa os filhos (pequenos), entrega o pai (maior) sem repetir','Indexa e entrega o documento inteiro'],1,'Duas unidades com dois papéis.'),
  devil:Q('“Então sempre entregue o pai.” Procede?',['Procede','Não: pais grandes estouram o orçamento, e para fato simples o filho basta; meça tokens por pergunta','Só com k = 1'],1,'Small-to-big troca tokens por completude.'),
  explica:'Filhos pequenos (frase, parágrafo) vão ao índice; cada um aponta para o pai (seção, página ou janela de frases). Na consulta, busca os filhos, deduplica os pais e entrega os pais. Ganha completude sem diluir o vetor; paga tokens e um armazenamento a mais. Contas ilustrativas: 3 filhos de 100 = 300 tokens; 3 pais distintos de 800 = 2.400.',
  reteste:Q('k = 3, e os três filhos vêm da mesma seção de 300 tokens. Quantos tokens de pai vão ao prompt (sem cabeçalho)?',['900','300','100'],1,'Deduplicação: o mesmo pai entra uma vez.'),
  tarefa:{texto:'Os chunks são de <b>30 tokens</b> por estrutura, ótimos para busca precisa, e a pergunta do reembolso falha. Sem aumentar o tamanho (≤ 30) e com <b>k ≤ 3</b>, faça uma <b>rodada inteira</b> passar.',setup:{tam:30},restricao:c=>c.tam<=30&&c.topk<=3,
   check:P=>rodadaOk(P),dica:'O pedaço que acha precisa ser o mesmo que vai ao prompt?',ok:'Os filhos pequenos continuam achando a seção; o modelo recebe a seção inteira, com a frase que introduz a lista e os três itens.'}},
 {id:'contexto',nome:'Contexto acrescentado: cabeçalho e resumo',curto:'Contexto',
  main:Q('Estrutura sem cabeçalho contextual. O que acontece com “Por quantos dias o plano Pro guarda os logs?”',['Fica inteira','Fica ambígua: “90 dias” e “30 dias” chegam sem dizer qual plano é qual','Some do top-k'],1,'O título foi para o metadado, não para o texto.',
   {setup:{cab:false},rotulo:'sem cabeçalho',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>{const r=rodada(P).find(x=>x.q==='q1');return r?`Plano Pro: ${r.motivo}.`:'—'}}),
  nar:Q('O título da seção está no metadado do chunk. Ele influencia a similaridade?',['Sim, sempre','Não, a menos que seja escrito no texto que vira vetor','Só no BM25'],1,'Metadado filtra; texto é o que vira embedding.'),
  devil:Q('“Então gere um resumo por LLM para cada chunk; é sempre melhor que um cabeçalho.” Procede?',['Procede','Não: custa uma chamada por chunk na ingestão (com o documento no prompt); se o caminho de títulos já identifica o trecho, o cabeçalho determinístico resolve mais barato','Só se o documento for curto'],1,'Meça o ganho contra o custo de ingestão.'),
  explica:'Cabeçalho contextual: escreva “documento v2 › seção” no texto do chunk; o embedding e o modelo passam a saber de onde é o trecho. Variação mais cara: um contexto curto gerado por LLM (Contextual Retrieval, descrito pela Anthropic em 2024). Alternativa que também resolve: entregar o pai, que contém o título. Custo: tokens por chunk e, no caso do LLM, ingestão.',
  reteste:Q('Contratos de 40 clientes com cláusulas quase iguais. O que pôr no texto do chunk?',['Nada','Cliente e número da cláusula no cabeçalho do chunk (e cliente também no filtro)','Só o número da página'],1,'O que distingue os trechos precisa estar no texto.'),
  tarefa:{texto:'Corte <b>por estrutura</b>, sem parent-document, e a pergunta do plano Pro chega ambígua. Mantendo estrutura e sem pai, faça uma <b>rodada inteira</b> passar.',setup:{cab:false},restricao:c=>c.estrategia===2&&!c.pai,
   check:P=>rodadaOk(P),dica:'O nome do plano existe no documento. Onde ele está hoje, e onde precisaria estar para a busca e o modelo o verem?',ok:'Com o caminho “Guia Vela v2 › Planos › Pro” no texto, o chunk certo ganha da busca e o modelo sabe de qual plano são os 90 dias.'}},
 {id:'metadados',nome:'Metadados para filtro: versão e vigência',curto:'Metadados',
  main:Q('Filtro de versão desligado. O que entra no prompt da pergunta do webhook?',['Só a v2','A v1 (token fixo) junto com a v2 (HMAC)','Nada'],1,'Textos quase iguais empatam.',
   {setup:{filtro:false},rotulo:'sem filtro',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>`Versão antiga no prompt em ${rodada(P).filter(r=>r.velho).length} de 6 consultas.`}),
  nar:Q('Por que a similaridade não resolve versões?',['Porque o índice é lento','Porque v1 e v2 do mesmo trecho são quase o mesmo texto; nada no vetor diz qual vale','Porque a v1 é menor'],1,'Vigência é regra, não relevância.'),
  devil:Q('“Basta apagar a v1 do índice.” Procede?',['Procede sempre','Às vezes; mas se a v1 precisa existir (clientes antigos, auditoria) ou se a reingestão falha no meio, só o metadado + filtro garante a exclusão na consulta','Nunca'],1,'Filtro na busca é a garantia; limpeza é higiene.'),
  explica:'Grave na ingestão: documento, versão, seção, vigência, tenant, idioma, estratégia de corte. Filtre <b>na busca</b> o que é regra (versão vigente, tenant). Não use filtro para remendar relevância. Metadado também permite reindexar uma estratégia nova ao lado da antiga.',
  reteste:Q('Base multi-cliente. Onde a separação por cliente deve acontecer?',['No ranking','No filtro da busca, pelo metadado do cliente','No prompt, pedindo ao modelo para ignorar outros clientes'],1,'Isolamento é regra.'),
  tarefa:{texto:'A v1 do guia continua indexada (alguns clientes ainda a usam) e respostas contraditórias chegam ao prompt. <b>Sem apagar nada</b> e com k ≥ 2, faça uma <b>rodada inteira</b> passar.',setup:{filtro:false},restricao:c=>c.topk>=2,
   check:P=>rodadaOk(P)&&rodada(P).every(r=>!r.velho),dica:'O que distingue a v1 da v2 não está no texto, está em um campo guardado ao lado do vetor.',ok:'Com o filtro de versão na busca, a v1 continua no índice para quem precisa, mas nunca compete com a vigente.'}},
 {id:'medir',nome:'Medir: recall do trecho-resposta e tokens',curto:'Medir',
  main:Q('Recursivo de 200. O recall fica em 100%. O que mais olhar antes de aprovar?',['Nada','Os tokens por pergunta: centenas a mais que o corte por estrutura','O número de documentos'],1,'Mesmo recall com o dobro de tokens é pior.',
   {setup:{estrategia:1,tam:200},rotulo:'recursivo 200',ate:P=>rodada(P).length>=6,tempo:12,resultado:P=>`Recall ${pctS(recall(rodada(P)))}, ${Math.round(tokMed(rodada(P)))} tokens por pergunta.`}),
  nar:Q('Você trocou a estratégia de corte. Por que o gabarito “chunk 17” não serve mais?',['Serve','Os chunks e seus ids mudam; o gabarito precisa ser o trecho do documento','Porque o modelo mudou'],1,'Rotule trechos, não ids.'),
  devil:Q('“Recall de 100% nas 6 perguntas: pode ir para produção.” Procede?',['Procede','Não: 6 perguntas é amostra mínima; separe por tipo, use um conjunto que você não usou para ajustar e acompanhe tokens','Só se o MRR for 1'],1,'Avaliação pequena serve para didática e regressão, não para prova.'),
  explica:'Gabarito por trecho do documento (frase, linha, bloco), checado como “chegou inteiro ao contexto?”. Meça no k real, junto com tokens por pergunta, e separe por tipo (tabela, código, lista, contexto, versão). Ajuste parâmetros num conjunto e confirme em outro (lab Evals).',
  reteste:Q('A: recall 100%, 580 tokens por pergunta. B: recall 100%, 190 tokens. Orçamento de 600. Qual escolher?',['A, mais contexto é melhor','B: mesmo recall, mais folga e menor custo','Tanto faz'],1,'Folga no orçamento também protege perguntas maiores.'),
  tarefa:{texto:'O recursivo de 200 acerta tudo, mas gasta tokens demais. Com <b>k ≤ 3</b>, faça uma <b>rodada inteira</b> passar com <b>média ≤ 250 tokens por pergunta</b>.',setup:{estrategia:1,tam:200},restricao:c=>c.topk<=3,
   check:P=>rodadaOk(P)&&tokMed(rodada(P))<=250,dica:'Compare as estratégias olhando os dois contadores juntos. Onde os chunks carregam só o necessário?',ok:'Mesmo recall com menos da metade dos tokens: chunks alinhados ao documento não carregam vizinhos inúteis para o prompt.'}}],

diagnostico:[
 Q('Janela de 500 com sobreposição de 100 num documento de 10.000 tokens. Quantos chunks?',['20','25','24','Não sei'],1,'',{skill:'janela'}),
 Q('Um bloco de código maior que o tamanho máximo, no corte recursivo, tende a…',['Ficar inteiro','Ser partido nos separadores menores','Ser descartado','Não sei'],1,'',{skill:'estrutura'}),
 Q('No parent-document, o que vai ao índice vetorial?',['O pai','Os filhos pequenos','O documento inteiro','Não sei'],1,'',{skill:'pai'}),
 Q('O título da seção só no metadado do chunk entra no embedding?',['Sim','Não, a menos que seja escrito no texto','Só em Markdown','Não sei'],1,'',{skill:'contexto'}),
 Q('Para comparar duas estratégias de corte, o gabarito deve apontar para…',['O id do chunk','O trecho do documento que responde','O documento inteiro','Não sei'],1,'',{skill:'medir'})],

final:{pergunta:Q('Palco: janela fixa de 200 sem sobreposição, sem cabeçalho e sem filtro de versão. Qual o conjunto mínimo de mudanças para recall de 100% gastando pouco?',['Só ligar o filtro','Filtro de versão, cortar por estrutura (ou algo que não parta código e tabela) e devolver o contexto do título (cabeçalho ou pai)','Só sobreposição de 50','Aumentar o k'],1,'São três falhas diferentes: versão antiga competindo, corte que parte o código e trecho sem o título. A sobreposição conserta o corte, mas gasta mais que o dobro de tokens.',
  {setup:{estrategia:0,tam:200,ov:0,cab:false,filtro:false},rotulo:'fixo 200, sem cabeçalho, sem filtro',tempo:6}),
 tarefa:{texto:'Partindo de <b>janela fixa de 200, sem sobreposição, sem cabeçalho e sem filtro</b>: com <b>k ≤ 3</b>, faça uma <b>rodada inteira</b> com as 6 respostas inteiras, <b>nenhuma versão antiga no prompt</b> e <b>média ≤ 250 tokens por pergunta</b>.',
  setup:{estrategia:0,tam:200,ov:0,cab:false,filtro:false},restricao:c=>c.topk<=3,
  check:P=>rodadaOk(P)&&rodada(P).every(r=>!r.velho)&&tokMed(rodada(P))<=250,
  dica:'Três problemas independentes: o que compete sem dever, o que é partido e o que chega sem identificação. Depois confira o custo.',
  ok:'Filtro de versão na busca, corte que respeita o documento e contexto do título no chunk: cada resposta chega inteira, vigente e identificável, com folga no orçamento.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico.',itens:[
  ['Case 1 · O bot que inventava parâmetros','<p><b>Contexto.</b> Documentação de API em Markdown, janela fixa de 1.000 caracteres. <b>Sintoma.</b> Exemplos de configuração vinham pela metade e o modelo completava com campos que não existem. <b>Investigação.</b> Amostra de 50 chunks: um em cada cinco cortava um bloco de código. <b>Correção.</b> Corte por estrutura com código atômico e teto maior só para blocos de código. <b>Aprendizado.</b> Olhe os chunks, não só as métricas.</p>'],
  ['Case 2 · A tabela sem cabeçalho','<p><b>Contexto.</b> Tabela de preços por região com 200 linhas. <b>Sintoma.</b> “Quanto custa na região Sul?” respondia com o valor de outra coluna. <b>Correção.</b> Tabela dividida em blocos de 20 linhas com o cabeçalho repetido e o nome da tabela no cabeçalho contextual. <b>Aprendizado.</b> Linha de tabela sozinha não é unidade de sentido.</p>'],
  ['Case 3 · Duas versões do manual','<p><b>Contexto.</b> Manual v3 publicado; v2 mantida para clientes antigos. <b>Sintoma.</b> Respostas misturavam prazos das duas versões. <b>Decisão.</b> Metadado <code>versao</code> e <code>clientes_ativos</code> na ingestão; filtro pela versão do contrato do usuário na busca. <b>Aprendizado.</b> Vigência é regra de negócio, não ajuste de ranking.</p>'],
  ['Case 4 · Small-to-big que estourou o prompt','<p><b>Contexto.</b> Parent-document com pai = capítulo. <b>Sintoma.</b> Perguntas simples levavam três capítulos ao prompt; latência e custo subiram e o modelo se perdia. <b>Correção.</b> Pai = janela de 5 frases em volta do filho; teto de tokens e deduplicação. <b>Aprendizado.</b> O pai deve ser a menor unidade que responde.</p>']]}]},
 {tipo:'grupo',titulo:'Onde isso vive na prática',blocos:[
  {tipo:'tabela',head:['Peça','O que procurar na sua stack'],rows:[
   ['Splitter recursivo','LangChain tem o <code>RecursiveCharacterTextSplitter</code> (tamanho, sobreposição e lista de separadores); LangChain4j tem <code>DocumentSplitters.recursive(...)</code>. Confira na documentação da sua versão se o tamanho é contado em caracteres ou tokens.'],
   ['Splitter por estrutura','Splitters por cabeçalho de Markdown/HTML e por linguagem de programação existem em várias bibliotecas. Verifique se o título fica no texto ou só no metadado: isso decide se ele entra no embedding.'],
   ['Parent-document','Algumas bibliotecas oferecem um retriever de documento pai (LangChain tem o <code>ParentDocumentRetriever</code>). Dá para fazer à mão: metadado <code>pai</code> no filho e um armazenamento chave-valor para os pais.'],
   ['Filtro por metadado','Bancos vetoriais e o pgvector (com <code>WHERE</code>) aceitam filtro; o comportamento com índice aproximado muda por produto e versão (veja o lab Bancos vetoriais).']],nota:'Nomes conferidos como existentes; parâmetros, padrões e assinaturas mudam por versão: confira a documentação antes de usar. Nenhum número de desempenho aqui.'}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Por que não usar sempre chunks bem pequenos?',partes:[['Resposta.','Porque achar e responder pedem unidades diferentes: pequeno acha bem uma frase, mas perde o entorno (itens de lista, cabeçalho de tabela, título). Small-to-big separa as duas coisas.'],['Armadilha.','Dizer que chunk pequeno é “mais preciso” sem falar de completude e de tokens.','mid']]},
   {q:'Como você escolheria a estratégia de chunking de um corpus novo?',partes:[['Resposta.','Montar perguntas reais por tipo, rotular trechos-resposta, medir recall do trecho e tokens por pergunta para 2 ou 3 estratégias (linha de base recursiva, estrutura se houver, semântico se não houver), olhar amostras de chunks e só então afinar tamanho, sobreposição e contexto.']]},
   {q:'Quanto custa uma sobreposição de 20%?',partes:[['Resposta.','O índice cresce perto de 1 / (1 − 0,2) = 1,25 vezes; para 10.000 tokens e janela de 500 (sobreposição 100): 25 chunks e 12.400 tokens. E cada chunk recuperado repete parte do vizinho no prompt.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: corte este documento meu com janela fixa e por estrutura e mostre onde cada um parte algo.','Falhas: liste as perguntas do meu domínio que dependem do título ou da versão.','Arquiteto: desenhe ingestão com parent-document, cabeçalho contextual e reindexação de estratégia sem janela vazia.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Token · chunk · embedding · top-k · orçamento de contexto'],['Dependentes','Sobreposição · recursivo por separadores · corte por estrutura · semântico e limiar · cabeçalho contextual · metadados e filtro'],['Avançados','Parent-document / sentence window · contexto gerado por LLM · versionar a estratégia de corte · avaliação por trecho-resposta'],['Labs relacionados','RAG ponta a ponta (antes) · Embeddings (antes) · Busca híbrida · Reranking · GraphRAG · Evals']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Chunk','Trecho indexado individualmente.'],['Sobreposição','Tokens repetidos entre chunks vizinhos.'],['Passo','Tamanho − sobreposição: quanto a janela anda.'],['Separador','Marca usada para cortar (seção, parágrafo, linha, frase).'],['Limiar','Similaridade mínima entre frases vizinhas para não quebrar.'],['Filho / pai','Pedaço pequeno indexado / unidade maior entregue.'],['Cabeçalho contextual','Texto do documento/seção prefixado no chunk.'],['Trecho-resposta','Parte do documento que responde a pergunta (gabarito).']]},
 {tipo:'lista',titulo:'Referências',itens:['Anthropic, “Introducing Contextual Retrieval” (blog, 2024): contexto por chunk gerado por LLM antes de indexar','Documentação de text splitters do LangChain (recursivo, por cabeçalho de Markdown, ParentDocumentRetriever) — consultar a versão em uso','Documentação de document splitters do LangChain4j — consultar a versão em uso','Labs vizinhos: <a href="../rag/">RAG ponta a ponta</a>, <a href="../embeddings/">Embeddings</a>, <a href="../evals/">Evals</a>']}]
};

/* ---------- Lab livre: os chunks da configuração atual e o ranking de uma pergunta ---------- */
window.TEMA.labExtra=function(box,{palco,el,H}){
 let qi=0,prev='';const out=el('div',{class:'stack'});
 const tbl=(head,rows)=>el('div',{style:'overflow-x:auto'},el('table',{class:'stack-t'},el('thead',null,el('tr',null,head.map(h=>el('th',{html:h})))),el('tbody',null,rows.map(r=>el('tr',null,r.map((c,i)=>el('td',{'data-l':head[i],html:String(c)})))))));
 const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;');
 const texto=ch=>{const pre=ch.extra.map(id=>'<i>'+esc(UID[id].txt)+'</i>');return pre.concat(ch.partes.map(p=>{const cut=!(p.a===p.u.a&&p.b===p.u.b);return (cut?'✂ ':'')+esc(p.u.txt)+(cut?' <b>['+(p.b-p.a)+'/'+p.u.tok+' tk]</b>':'')})).join(' ')};
 const bts=el('div',{class:'row',style:'flex-wrap:wrap;gap:6px'});
 QS.forEach((q,i)=>{const b=el('button',{class:'seg'+(i===0?' on':''),on:{click:()=>{qi=i;bts.querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');prev='';draw()}}},q.id);bts.append(b)});
 const draw=()=>{const c=palco.cfg,key=qi+'|'+sig(c);if(key===prev)return;prev=key;const q=QS[qi];
  const chunks=chunkar(c);const r=consultar(c,q,chunks);
  const nodes=[H('p',null,`<b>${q.id}</b> “${q.txt}” (${q.tipo}). Trecho-resposta: ${q.ans.map(id=>'“'+esc(UID[id].txt)+'”').join(' ')}`)];
  const pool=c.filtro?chunks.filter(ch=>ch.doc===2):chunks;
  const rank=pool.map(ch=>({ch,s:relevancia(q,ch)})).sort((x,y)=>y.s-x.s||x.ch.i-y.ch.i).slice(0,Math.max(c.topk+2,5));
  nodes.push(H('p','kicker',`Ranking (relevância ilustrativa; ${c.filtro?'só v2':'v1 e v2'}; top-${c.topk} entra)`),
   tbl(['#','Chunk','Relevância','Texto'],rank.map((x,i)=>[(i<c.topk?'<b>'+(i+1)+'</b>':String(i+1)),nomeCh(x.ch),f2(x.s),texto(x.ch)])));
  nodes.push(H('p',null,`${c.pai?'Entregue (pais): '+r.usados.map(it=>SECS[it.sec].nome+' · '+it.tok+' tk').join('; ')+'. ':''}Prompt: <b>${r.tokens} tokens</b>${r.fora?', '+r.fora+' fora do orçamento':''} → <b>${r.motivo}</b>.`));
  const v2=chunks.filter(ch=>ch.doc===2);
  nodes.push(H('p','kicker',`Chunks da v2 nesta configuração (${v2.length}; documento v2 = ${TOK_V2} tokens; indexados = ${v2.reduce((s,ch)=>s+ch.tok,0)} tokens)`),
   tbl(['#','Chunk','Texto'],v2.map((ch,i)=>[String(i+1),nomeCh(ch),(c.cab?'<span class="muted">'+esc(SECS[ch.sec].path)+' ›</span> ':'')+texto(ch)])));
  out.replaceChildren(...nodes)};
 box.append(H('h3',null,'Bancada: chunks e ranking'),H('p','muted','Documento fictício; tokens e relevância ilustrativos. ⚠ = v1 obsoleta · ✂ = unidade cortada (tokens incluídos/total) · itálico = cabeçalho de tabela repetido. Muda junto com os controles do palco.'),bts,out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
