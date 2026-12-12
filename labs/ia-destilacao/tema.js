/* Tema: Destilação e modelos pequenos. Simulação didática e determinística: acurácias, custos e prazos são ILUSTRATIVOS (fórmulas do palco, não medições de modelo real). Cenário fictício: triagem de chamados de uma operadora de internet inventada. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const NS=[1000,2000,5000,10000,20000,50000];
const VS=[100000,200000,300000,400000,600000,1000000,2000000,5000000];
const G=[0,1,3,4,4.5,4,3.5,3,2.5,2,1.5]; /* ganho ilustrativo dos soft labels por temperatura T (índice = T) */
const PROF=93,CP=3; /* professor: acurácia no teste humano (%), custo por mil chamadas (R$ ilustrativo) */
const f1=v=>(Math.round(v*10)/10).toFixed(1).replace('.',',');
const pct=v=>f1(v*100)+'%';
const mil=v=>{const s=String(Math.round(Math.abs(v)));return (v<0?'−':'')+s.replace(/\B(?=(\d{3})+(?!\d))/g,'.')};
const rs=v=>'R$ '+mil(v);
const vtx=v=>v>=1e6?(v/1e6).toString().replace('.',',')+' mi':(v/1000)+' mil';
const ntx=n=>n>=1000?(n/1000)+' mil':String(n);

/* ---------- modelo didático ---------- */
function treino(c){const n=NS[c.nI],base=c.medio?89:84;
 const d=n<20000?-4*Math.log2(20000/n):Math.log2(n/20000);
 const softOk=c.soft&&c.logits,g=softOk?G[c.T]*(n<=5000?1.5:1):0;
 let real=Math.min(PROF-1,base+d+g-(c.filtro?0:5));if(!c.estreita)real-=22;real=Math.round(real*10)/10;
 const rel=c.vaza?Math.min(99,Math.round((real+9)*10)/10):real;
 return {n,real,rel,softOk,g,d,ruido:c.filtro?2:12}}
function custos(c){const n=NS[c.nI],V=VS[c.vI];
 const o=c.ood?.2:0,f=c.fb?(1-o)*.06+o*.8:0;
 const ca=c.nuvem?(c.medio?1.5:.9):(c.medio?.4:.2),host=c.nuvem?0:(c.medio?1200:600);
 const ger=n*CP/1000,ver=c.filtro?n*CP/1000:0,rev=c.filtro?600:0,tr=c.medio?900:300,C=ger+ver+rev+tr;
 const porMil=CP-ca-f*CP,E=V/1000*porMil-host,meses=E>0?C/E:Infinity,vmin=porMil>0?host/porMil*1000:Infinity;
 return {n,V,o,f,ca,host,ger,ver,rev,tr,C,porMil,E,meses,vmin,prof:V/1000*CP,aluno:host+V/1000*(ca+f*CP)}}
function esperado(c,real){const o=c.ood?.2:0,rI=c.fb?.06:0,rO=c.fb?.8:0,a=real/100;
 return (1-o)*((1-rI)*a+rI*.93)+o*((1-rO)*.40+rO*.85)}
const SIGT=['estreita','medio','logits','soft','T','nI','filtro','vaza'];
const SIGP=['ood','fb','nuvem','vI'];
const sig=(c,ks)=>ks.map(k=>String(c[k])).join('|');
const pronto=P=>!!(P.s.aval&&P.s.fase==='prod');
const prodAcc=P=>P.s.prod.req?P.s.prod.ok/P.s.prod.req:0;

function bres(s,k,rate){const i=s.bk[k]||0;s.bk[k]=i+1;return Math.floor((i+1)*rate+.5)>Math.floor(i*rate+.5)}
function zeraProd(s){s.gen=(s.gen||0)+1;s.prod={req:0,ok:0,fb:0,ood:0,i:0};s.bk={}}
function producao(P){const c=P.cfg,s=P.s,a=s.aval;if(!a)return;const i=s.prod.i++,gen=s.gen;
 const isO=c.ood&&i%5===4,rate=c.fb?(isO?.8:.06):0,rot=rate>0&&bres(s,isO?'ro':'ri',rate);
 const acc=rot?(isO?.85:.93):(isO?.40:a.real/100),ok=bres(s,(rot?'p':'a')+(isO?'o':'i'),acc);
 const fim=()=>{if(gen!==s.gen)return;s.prod.req++;if(ok)s.prod.ok++;if(rot)s.prod.fb++;if(isO)s.prod.ood++;
  P.win('prod',ok?'ok':'fail');P.log('chamado',{fora:isO,professor:rot,ok});P.count('req')};
 const sai=()=>P.send('aluno','resp',ok?'ok':'fail',()=>{P.send('resp','custo',rot?'mid':'ok');fim()});
 P.send('traf','aluno',isO?'mid':'ok',()=>{if(rot)P.send('aluno','prof','mid',()=>P.send('prof','aluno','mid',sai));else sai()})}

const palco={
 nodes:[
  {id:'ent',label:'Entradas',x:.1,y:.16},{id:'prof',label:'Professor',x:.36,y:.16},{id:'sint',label:'Sintéticos',x:.62,y:.16},{id:'filt',label:'Filtro',x:.88,y:.16},
  {id:'teste',label:'Teste',x:.1,y:.5},{id:'aluno',label:'Aluno',x:.36,y:.5},{id:'treino',label:'Treino',x:.62,y:.5},
  {id:'traf',label:'Tráfego',x:.1,y:.84},{id:'resp',label:'Resposta',x:.62,y:.84},{id:'custo',label:'Custo',x:.88,y:.84}],
 edges:[{from:'ent',to:'prof'},{from:'prof',to:'sint'},{from:'sint',to:'filt'},{from:'filt',to:'treino'},{from:'treino',to:'aluno'},{from:'aluno',to:'teste'},
  {from:'traf',to:'aluno'},{from:'aluno',to:'prof',dash:true,show:c=>c.fb},{from:'aluno',to:'resp'},{from:'resp',to:'custo'}],
 defaults:{estreita:true,medio:false,logits:true,soft:true,T:4,nI:4,filtro:true,vaza:false,ood:false,fb:false,nuvem:false,vI:5},
 controls:[
  {type:'toggle',key:'estreita',label:'O aluno faz',onTxt:'só a triagem (6 filas)',offTxt:'triagem + redigir a resposta'},
  {type:'toggle',key:'medio',label:'Tamanho do aluno',onTxt:'M (maior)',offTxt:'P (menor)'},
  {type:'toggle',key:'logits',label:'Professor devolve probabilidades',onTxt:'sim',offTxt:'não (só texto)'},
  {type:'toggle',key:'soft',label:'Alvo do treino',onTxt:'soft labels (com T)',offTxt:'rótulos duros'},
  {type:'range',key:'T',label:'Temperatura T',min:1,max:10},
  {type:'range',key:'nI',label:'Exemplos sintéticos',min:0,max:5,fmt:v=>ntx(NS[v])},
  {type:'toggle',key:'filtro',label:'Filtro dos sintéticos',onTxt:'dedup + checagem + amostra',offTxt:'nenhum'},
  {type:'toggle',key:'vaza',label:'Conjunto de teste',onTxt:'do mesmo lote sintético (vazou!)',offTxt:'real, separado e deduplicado'},
  {type:'toggle',key:'ood',label:'Tráfego',onTxt:'20% fora da distribuição',offTxt:'parecido com o treino'},
  {type:'toggle',key:'fb',label:'Baixa confiança',onTxt:'vai ao professor',offTxt:'o aluno responde'},
  {type:'toggle',key:'nuvem',label:'Hospedagem do aluno',onTxt:'sob demanda',offTxt:'dedicada (custo fixo)'},
  {type:'range',key:'vI',label:'Chamados por mês',min:0,max:7,fmt:v=>vtx(VS[v])}],
 presets:[
  {label:'Destilação saudável',cfg:{}},
  {label:'Rótulos duros, poucos dados',cfg:{soft:false,nI:2}},
  {label:'Sintéticos sem filtro',cfg:{filtro:false}},
  {label:'Teste vazado',cfg:{vaza:true,soft:false,nI:2}},
  {label:'Produto novo (fora da distribuição)',cfg:{ood:true}},
  {label:'Volume baixo',cfg:{vI:1}},
  {label:'Aluno faz tudo',cfg:{estreita:false}}],
 counters:[
  {key:'testeC',label:'Teste: aluno × prof.',get:P=>{const a=P.s.aval;if(!a)return P.s.fase+'…';return f1(a.rel)+'%'+(a.rel!==a.real?' (real '+f1(a.real)+')':'')+' × '+PROF+'%'},dep:['aval']},
  {key:'ruidoC',label:'Rótulos ruins',get:P=>P.s.aval?P.s.aval.ruido+'%':'—',dep:['aval'],tone:'fail'},
  {key:'prodC',label:'Acerto em produção',get:P=>P.s.prod.req?pct(prodAcc(P))+' ('+P.s.prod.req+')':'—',dep:['req']},
  {key:'fbC',label:'Ao professor',get:P=>P.s.prod.req?pct(P.s.prod.fb/P.s.prod.req):'—',dep:['req'],tone:'mid'},
  {key:'ecoC',label:'Economia/mês',get:P=>rs(custos(P.cfg).E),dep:['aval']},
  {key:'eqC',label:'Equilíbrio',get:P=>{const m=custos(P.cfg).meses;return isFinite(m)?f1(m)+' meses':'nunca'},dep:['aval'],tone:'mid'}],
 windows:[{key:'prod',label:'Chamados em produção',size:20}],
 legend:[['ok','exemplo/resposta certa'],['mid','fora da distribuição ou ida ao professor'],['fail','resposta errada ou rótulo ruim'],['mute','descartado pelo filtro']],
 configNome:'destilar.py + custos.yml (ilustrativo)',
 init(P){const s={fase:'gerando',passo:0,aval:null,sigT:sig(P.cfg,SIGT),sigP:sig(P.cfg,SIGP)};zeraProd(s);return s},
 tick(P){const c=P.cfg,s=P.s,t=treino(c);
  const sT=sig(c,SIGT),sP=sig(c,SIGP);
  if(sT!==s.sigT){s.sigT=sT;s.fase='gerando';s.passo=0;s.aval=null;s.timers=0;zeraProd(s);P.log('retreino',{})}
  if(sP!==s.sigP){s.sigP=sP;zeraProd(s)}
  if(s.fase==='gerando')P.every('g',.35,()=>{P.path(['ent','prof','sint'],'ok');if(++s.passo>=5){s.fase='filtrando';s.passo=0}});
  else if(s.fase==='filtrando')P.every('f',.4,()=>{const ruim=s.passo%3===1;P.send('sint','filt',ruim?'fail':'ok',()=>{if(ruim&&c.filtro)P.flash('filt','mid');else P.send('filt','treino',ruim?'fail':'ok')});if(++s.passo>=4){s.fase='treinando';s.passo=0}});
  else if(s.fase==='treinando')P.every('t',.4,()=>{P.send('treino','aluno','ok');if(++s.passo>=4){s.fase='avaliando';s.passo=0}});
  else if(s.fase==='avaliando')P.every('a',.4,()=>{s.fase='esperando';P.send('aluno','teste',c.vaza?'fail':'ok',()=>{s.aval=t;s.fase='prod';P.log('avaliacao',{relatado:t.rel,real:t.real,prof:PROF});P.count('aval')})});
  else if(s.fase==='prod')P.every('p',.4,()=>producao(P))},
 paint(P){const c=P.cfg,s=P.s,t=treino(c),k=custos(c),a=s.aval;
  P.node('ent',{st:'on',sub:c.estreita?'6 filas':'triagem+texto'});
  P.node('prof',{st:c.fb&&(s.prod.fb||0)?'mid':'on',sub:c.logits?'texto + probs':'só texto'});
  P.node('sint',{st:s.fase==='gerando'?'on':'idle',sub:ntx(t.n)});
  P.node('filt',{st:c.filtro?'on':'alert',sub:c.filtro?'ruído 2%':'sem filtro'});
  P.node('treino',{st:s.fase==='treinando'?'on':'idle',sub:t.softOk?'soft · T='+c.T:'rótulos duros'});
  P.node('aluno',{st:a?(c.estreita?'on':'alert'):'idle',sub:(c.medio?'M':'P')+(a?' · '+f1(a.real)+'%':' · treinando')});
  P.node('teste',{st:c.vaza?'alert':a?'on':'idle',sub:a?(c.vaza?'vazou: '+f1(a.rel):'real '+f1(a.real)+'%'):'aguarda'});
  P.node('traf',{st:c.ood?'mid':'on',sub:c.ood?'20% fora':'como treino'});
  const ult=(P.w.prod||[]).slice(-10),err=ult.filter(x=>x==='fail').length;
  P.node('resp',{st:!s.prod.req?'idle':err>=3?'alert':'on',sub:s.prod.req?pct(prodAcc(P)):'—'});
  P.node('custo',{st:k.E>0?'on':'alert',sub:isFinite(k.meses)?f1(k.meses)+' meses':'não paga'})},
 configText(c){const t=treino(c),k=custos(c);return [
  '# destilar.py (ilustrativo; padrão de perda conferido, dados fictícios)',
  'tarefa  = '+(c.estreita?'"triagem em 6 filas"':'"triagem + redigir resposta"  # aberta demais p/ o aluno'),
  'aluno   = "'+(c.medio?'M':'P')+'"',
  'dados   = gerar_com_professor(sementes, n='+t.n+')',
  c.filtro?'dados   = filtrar(dados)   # dedup, checagem de rótulo, amostra humana':'# sem filtro: ~12% de rótulos ruins entram no treino',
  'teste   = '+(c.vaza?'amostra(dados)   # ERRO: mesmo lote sintético':'chamados_reais_rotulados()  # separado e deduplicado'),
  c.soft&&!c.logits?'# soft labels pedidos, mas o professor só devolve texto: treina com rótulos duros':'',
  t.softOk?'perda = a*T*T*KL(p_T || q_T) + (1-a)*CE(y, q_1)   # T = '+c.T:'perda = CE(y, q_1)   # rótulos duros',
  '',
  '# custos.yml (R$ ilustrativo)',
  'volume_mes: '+VS[c.vI],
  'professor_por_mil: '+CP,
  'aluno_por_mil: '+String(k.ca)+'   # '+(c.nuvem?'sob demanda':'dedicada'),
  'hospedagem_fixa_mes: '+k.host,
  'fallback: '+(c.fb?'confiança baixa -> professor ('+pct(k.f)+' esperado)':'desligado'),
  'treino_unico: '+Math.round(k.C)+'   # geração '+Math.round(k.ger)+' + verificação '+Math.round(k.ver)+' + revisão '+k.rev+' + treino '+k.tr,
  'economia_mes: '+Math.round(k.E),
  'equilibrio_meses: '+(isFinite(k.meses)?f1(k.meses):'nunca')].filter(x=>x!=='').join('\n')},
 leitura(P){const c=P.cfg,s=P.s,a=s.aval,k=custos(c),o=[];
  if(!a)return `Pipeline em andamento: <b>${s.fase}</b>. O professor gera ${ntx(NS[c.nI])} exemplos, o filtro limpa, o aluno treina e só então é medido.`;
  o.push(`Aluno ${c.medio?'M':'P'} no teste: <b>${f1(a.rel)}%</b>${a.rel!==a.real?` relatado, mas <b>${f1(a.real)}%</b> num teste real separado (o teste vazou)`:''}; professor ${PROF}%.`);
  if(!c.estreita)o.push('O aluno está fazendo uma tarefa aberta: a distância para o professor é grande. Recorte a parte estreita.');
  if(c.soft&&!c.logits)o.push('Soft labels pedidos, mas o professor só devolve texto: o treino caiu para rótulos duros.');
  if(!c.filtro)o.push('Sem filtro, cerca de 12% dos rótulos do treino estão errados ou duplicados.');
  if(s.prod.req)o.push(`Produção: ${pct(prodAcc(P))} de acerto em ${s.prod.req} chamados${c.fb?`, ${pct(s.prod.fb/s.prod.req)} foram ao professor`:''}.`);
  if(c.ood&&!c.fb)o.push('Chamados do produto novo caem fora da distribuição e o aluno erra com confiança.');
  o.push(k.E>0?`Economia de ${rs(k.E)}/mês contra ${rs(k.C)} de treino: equilíbrio em <b>${f1(k.meses)} meses</b>.`:`Com ${vtx(k.V)} chamados/mês o aluno custa mais que o professor (volume mínimo ≈ ${isFinite(k.vmin)?vtx(Math.ceil(k.vmin/1000)*1000):'—'}): <b>não se paga</b>.`);
  return o.join(' ')}
};

/* ---------- conteúdo ---------- */
const CON=[
 ['Destilação de conhecimento','Treinar um modelo menor (aluno) para imitar as saídas de um maior (professor) numa tarefa.','O aluno aprende com rótulos gerados pelo professor (rótulos duros) ou com a distribuição de probabilidades dele (soft labels). O objetivo é chegar perto da qualidade do professor <b>nessa tarefa</b> com custo e latência menores por chamada.','Um aprendiz que estuda as provas corrigidas por um mestre, não o livro inteiro.','Professor classifica 20 mil chamados sintéticos; um modelo pequeno aprende a triagem.'],
 ['Rótulos duros','Só a classe escolhida pelo professor (one-hot).','Basta o texto da resposta do professor. Perde a informação de “quase”: que o chamado de conexão também tinha cara de cobrança.','Gabarito com só a letra certa.','<code>{"texto":"...","fila":"conexao"}</code>'],
 ['Soft labels e temperatura','A distribuição de probabilidades do professor, suavizada por T.','p<sub>i</sub> = exp(z<sub>i</sub>/T) / Σ<sub>j</sub> exp(z<sub>j</sub>/T). T = 1 é o softmax comum; T maior achata a distribuição e expõe as classes “quase certas” (o chamado “conhecimento escuro”). Exige acesso aos logits ou probabilidades do professor.','Gabarito comentado: “é A, mas B era tentador”.','Logits [5, 3, 1, −1]: T = 1 dá [0,865; 0,117; 0,016; 0,002]; T = 4 dá [0,455; 0,276; 0,167; 0,102].'],
 ['Perda de destilação','Mistura de KL nos soft labels e entropia cruzada no rótulo.','L = α·T²·KL(p<sub>T</sub> ‖ q<sub>T</sub>) + (1 − α)·CE(y, q<sub>1</sub>). O fator T² compensa o gradiente do termo suave, que encolhe com 1/T²: a derivada de T²·KL em relação ao logit do aluno s<sub>i</sub> é T·(q<sub>i</sub> − p<sub>i</sub>).','Nota final = parte pela imitação do mestre, parte pelo gabarito oficial.','Com T = 4 e α = 0,5 no exemplo do palco: 0,5·0,655 + 0,5·0,631 = 0,643.'],
 ['Dados sintéticos','Entradas e rótulos produzidos pelo professor a partir de sementes.','Varie categoria, tom, tamanho e erros de digitação nas sementes; peça saída em formato fixo. O professor erra e repete: sem filtro, o aluno aprende os erros e o vício de estilo.','Exercícios gerados pelo professor: bons, mas com repetição e alguns gabaritos errados.','Sementes por fila × perfis de cliente × canais.'],
 ['Filtro e descontaminação','Deduplicar, checar rótulo, revisar amostra e remover o que se parece com o teste.','Dedup exato e por quase-duplicata (n-gramas ou similaridade de embeddings); segunda opinião do professor ou regra; amostra revisada por humano; e checagem de sobreposição contra o conjunto de teste.','Revisar a lista de exercícios antes de entregar à turma.','12% de ruído vira 2% depois do filtro (palco, ilustrativo).'],
 ['Fora da distribuição (OOD)','Entradas diferentes das que o aluno viu no treino.','O aluno é estreito: produto novo, outro idioma, mensagem longa. Modelos pequenos costumam errar <b>com confiança</b> nesses casos; o limiar de confiança pega só parte. Mitigação: encaminhar baixa confiança ao professor, monitorar taxa de encaminhamento e re-treinar.','O aprendiz que só viu bicicletas e recebe um patinete.','Produto novo: aluno acerta 40% desses chamados; professor 85% (ilustrativo).'],
 ['Ponto de equilíbrio','Quando a economia mensal paga o custo único de destilar.','Economia/mês = V/1000 · (c<sub>prof</sub> − c<sub>aluno</sub> − f·c<sub>prof</sub>) − hospedagem fixa. Meses = custo único / economia. Se a economia é ≤ 0, nunca se paga. Volume mínimo = hospedagem / (c<sub>prof</sub> − c<sub>aluno</sub> − f·c<sub>prof</sub>) por mil.','Comprar a máquina só vale se você usa o suficiente.','1 mi/mês: 1000·2,8 − 600 = R$ 2.200/mês; custo único R$ 1.020 → 0,5 mês (ilustrativo).']];

const CODE_LOSS=['# PyTorch: perda de destilação (Hinton et al., 2015)','import torch.nn.functional as F','','def perda_destilacao(s, t, y, T=4.0, a=0.5):','    # s: logits do aluno, t: logits do professor, y: rótulos (índices)','    suave = F.kl_div(F.log_softmax(s / T, dim=-1),','                     F.softmax(t / T, dim=-1),','                     reduction="batchmean") * T * T','    dura = F.cross_entropy(s, y)','    return a * suave + (1 - a) * dura'].join('\n');
const CODE_GEN=['# pseudocódigo: gerar e rotular com o professor','para fila em FILAS:','  para perfil em PERFIS:          # tom, canal, tamanho, erros de digitação','    pedido = modelo_de_prompt(fila, perfil)','    texto  = professor.gerar(pedido)','    rotulo = professor.classificar(texto)   # duro; ou probabilidades, se houver','    salvar({texto, rotulo, fila_pedida: fila})'].join('\n');
const CODE_FILT=['# pseudocódigo: filtro antes de treinar','dados = dedup_exato(dados)','dados = dedup_quase(dados, limiar=0.9)          # similaridade de n-gramas/embeddings','dados = [d for d in dados if d.rotulo == d.fila_pedida]   # rótulo coerente com o pedido','amostra_humana(dados, n=200)                    # mede o ruído restante','dados = remover_parecidos_com(dados, teste)      # descontaminação'].join('\n');
const CODE_EQ=['# ponto de equilíbrio (R$ ilustrativo)','custo_unico = geracao + verificacao + revisao + treino','por_mil     = c_prof - c_aluno - f * c_prof     # f = fração que vai ao professor','economia    = volume / 1000 * por_mil - hospedagem_fixa','meses       = custo_unico / economia  if economia > 0 else "nunca"','','# palco, padrão: 1020 / (1000 * (3 - 0.2) - 600) = 1020 / 2200 = 0,46 mês','# 300 mil/mês:   1020 / (300 * 2.8 - 600)       = 1020 / 240  = 4,25 meses'].join('\n');
const fl=(rows,foco)=>rows.map((r,i)=>({t:r[0],d:r[1],code:r[2]||undefined,foco:foco[i]&&foco[i].foco,caminho:foco[i]&&foco[i].caminho,tipo:foco[i]&&foco[i].tipo,cfg:foco[i]&&foco[i].cfg}));

window.TEMA={
id:'ia-destilacao',titulo:'Destilação e modelos pequenos',curto:'Destilação',alvo:4,
premissa:'Nível assumido: intermediário. Você já usa LLM por API, fez o lab de Fine-tuning (treino, validação, overfitting, baseline) e o de Evals (dataset e métricas). Cenário fictício: triagem de chamados de uma operadora de internet inventada. Acurácias, custos e prazos do palco são ilustrativos (fórmulas didáticas); as contas de softmax, KL e ponto de equilíbrio são exatas e foram conferidas por script.',
palco,
inicio:{titulo:'Um modelo pequeno só precisa ser bom em uma coisa',
 lead:'Um modelo grande resolve a triagem de chamados muito bem, mas cada chamada custa e demora. Se a tarefa é estreita e o volume é alto, dá para usar o grande como <b>professor</b>: ele gera e rotula exemplos, e um modelo pequeno (<b>aluno</b>) aprende a imitá-lo nessa tarefa. O ganho só é real se o aluno for medido num teste honesto, se alguém cuidar do que ele não sabe e se a conta de custo fechar.',
 pontos:[['Quando basta um pequeno','Tarefa estreita e estável (classificar, extrair campos, rotear), volume alto, latência ou privacidade importando. Tarefa aberta (redigir, raciocinar sobre o novo) fica longe do professor.'],
  ['Rótulos duros × soft labels','O texto do professor dá a classe; as probabilidades dele, suavizadas pela temperatura T, ensinam também o que é “quase”. Soft labels exigem acesso a logits ou probabilidades.'],
  ['Dados sintéticos com filtro','O professor gera e rotula, mas erra e se repete. Deduplicar, checar e revisar amostra antes de treinar; tirar do treino o que se parece com o teste.'],
  ['O que se perde','Fora da distribuição o aluno erra com confiança. Encaminhar baixa confiança ao professor protege a qualidade e custa parte da economia.'],
  ['A conta','Custo único de gerar, filtrar e treinar contra economia por mês. Com volume baixo ou hospedagem fixa cara, o aluno nunca se paga.']]},
labIntro:'Mexa no alvo do treino, na temperatura, no filtro, no teste, no tráfego e na hospedagem. A cada mudança de treino o aluno é re-treinado e re-medido; mudanças de produção zeram só as estatísticas de produção. Abaixo, a conta do softmax com temperatura e da perda KL para um chamado fictício, com o T atual.',

context:[
 {titulo:'O professor custa caro por chamada',cfg:{vI:5},texto:'A operadora fictícia recebe 1 milhão de chamados por mês, e um modelo grande faz a triagem em 6 filas. Funciona, mas cada chamada paga o professor inteiro. A tarefa é estreita: a mesma pergunta, as mesmas 6 respostas possíveis.',olhe:'o caminho Entradas → Professor → Sintéticos: é o professor ensinando, uma vez.',foco:['prof','ent']},
 {titulo:'Destilar: o professor ensina, o aluno atende',cfg:{},texto:'O professor gera 20 mil chamados sintéticos e rotula com probabilidades. O filtro limpa, o aluno P treina com soft labels (T = 4) e é medido num teste real, separado. Em produção, só o aluno responde.',olhe:'Teste 88,5% × 93% do professor, e equilíbrio em menos de 1 mês (ilustrativo).',foco:['treino','aluno','teste']},
 {titulo:'O teste que vazou',cfg:{vaza:true,soft:false,nI:2},texto:'Com pressa, alguém tirou o teste do mesmo lote sintético. O aluno “acerta” 85%, porque já viu frases quase iguais no treino. Num teste real, separado, ele faz 76%.',olhe:'o contador do teste mostrando “relatado” e “real” diferentes; o nó Teste em alerta.',foco:['teste','sint']},
 {titulo:'Produto novo: fora da distribuição',cfg:{ood:true},texto:'A operadora lança um serviço novo. 20% dos chamados falam de coisas que não existiam nos sintéticos. O aluno classifica com confiança e erra muito nesses casos.',olhe:'tokens violeta saindo do Tráfego e a janela de produção ficando vermelha; acerto cai para perto de 79%.',foco:['traf','aluno','resp']},
 {titulo:'Baixa confiança vai ao professor',cfg:{ood:true,fb:true},texto:'Chamados em que o aluno tem baixa confiança sobem para o professor. Boa parte dos fora da distribuição é pega; alguns passam. A qualidade volta para a faixa de 86% a 88% (ilustrativo), e a economia cai porque ~21% das chamadas pagam o professor.',olhe:'a aresta tracejada Aluno ↔ Professor e o contador “Ao professor”.',foco:['aluno','prof']},
 {titulo:'Volume baixo: nunca se paga',cfg:{vI:1},texto:'Num produto com 200 mil chamados por mês e o aluno numa máquina dedicada, a economia por chamada não cobre o custo fixo da hospedagem. O aluno é tecnicamente bom e financeiramente ruim.',olhe:'Economia negativa e Equilíbrio “nunca”; teste com hospedagem sob demanda.',foco:['custo']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../fine-tuning/">Fine-tuning e LoRA</a> (treino, validação, overfitting, baseline few-shot) e <a href="../evals/">Evals</a> (dataset, métricas, regressão). Ajuda: <a href="../ia-tokenizacao-custo/">Tokenização e custo</a>. <b>Depois:</b> Roteamento e cascata de modelos (o fallback daqui, generalizado) e Quantização na prática (outra forma de encolher). <b>Este lab não ensina</b> LoRA e hiperparâmetros de treino (já estão em Fine-tuning), poda, quantização nem escolha de modelo ou fornecedor.</p>'],
  ['A propriedade a preservar','<p>Trocar o professor pelo aluno <b>não pode piorar o que o usuário recebe além do limite combinado</b>, medido num teste real e separado, e a troca tem de se pagar num prazo definido. Um aluno que “acerta 97%” num teste vazado, ou que economiza mas erra o produto novo, viola a propriedade.</p>'],
  ['Por que soft labels ajudam','<p>O rótulo duro diz só “conexão”. A distribuição do professor diz “conexão, mas cobrança tinha 28% de chance com T = 4”: informação sobre a semelhança entre classes, por exemplo. O aluno recebe mais sinal por exemplo, o que costuma ajudar mais quando há poucos dados. Com T alto demais a distribuição fica quase uniforme e o sinal some; T é hiperparâmetro, escolhido na validação.</p>'],
  ['Acesso ao professor','<p>Soft labels precisam dos logits ou das probabilidades. Com modelo aberto rodando localmente você tem tudo. Por API, muitas vezes só vem o texto, ou só as log-probabilidades de alguns tokens: aí a destilação é por rótulo duro ou por sequência (o aluno imita o texto gerado). O palco tem um controle para isso.</p>'],
  ['Termos de uso e dados (cuidado geral)','<p>Antes de usar saídas de um modelo para treinar outro, leia os termos de uso do provedor do professor e a licença do modelo (se for aberto): alguns restringem esse uso. Isto não é parecer jurídico; na dúvida, consulte quem cuida disso na sua organização. Os chamados enviados ao professor não podem levar dados pessoais sem base para isso: use sementes fictícias ou anonimizadas.</p>'],
  ['Simplificações do palco','<p>A acurácia do aluno é uma fórmula: base do tamanho + efeito de log da quantidade de dados + ganho dos soft labels por T − penalidade de ruído. Os chamados em produção seguem um padrão fixo (1 a cada 5 fora da distribuição quando ligado) e acertos distribuídos de forma determinística, para as provas serem reproduzíveis. Custos em R$ são <b>ilustrativos</b>: nenhum preço real de modelo, GPU ou provedor.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “Destilar, passo a passo”.</li><li>Lab: a conta do softmax com T e da KL no painel de baixo; presets.</li><li>Passos “Fora da distribuição e custo” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Usar o modelo grande direto (com prompt)','Volume baixo ou incerto; tarefa aberta ou mudando toda semana; ainda não há teste real rotulado.','Volume alto e tarefa estável, com latência ou custo por chamada estourando.','Zero custo de treino e máxima generalidade; paga o professor em toda chamada.'],
   ['Modelo pequeno pronto + prompt/few-shot','A tarefa é simples e o pequeno já atinge a meta no teste sem treino.','O teste mostra distância grande para a meta.','Barato e sem pipeline de dados; qualidade limitada ao que o pequeno já sabe.'],
   ['Destilar com rótulos duros','Professor só devolve texto; muitos exemplos baratos de gerar; tarefa estreita.','Poucos exemplos e classes parecidas entre si.','Simples de montar; perde a informação de “quase”, precisa de mais dados.'],
   ['Destilar com soft labels (T)','Acesso a logits/probabilidades (modelo aberto ou API que devolve); dados limitados.','Professor fechado sem probabilidades; tarefa gerativa longa.','Mais sinal por exemplo; exige guardar distribuições e escolher T e α na validação.'],
   ['Aluno + fallback ao professor','Há entradas fora da distribuição que importam; erro custa caro.','Volume no limite do equilíbrio: o fallback come a economia.','Protege a qualidade; reduz a economia na proporção f e depende de confiança calibrada.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Teste vazado ou medido contra o professor','<p><b>Como acontece:</b> o teste sai do mesmo lote sintético (quase-duplicatas do treino) ou é rotulado pelo próprio professor. <b>Impacto:</b> número alto e falso; a decisão de troca é tomada no escuro. <b>Detecção:</b> teste real, rotulado por humanos, separado antes de gerar sintéticos; checagem de sobreposição de n-gramas entre treino e teste. <b>Recuperação:</b> refazer a medição antes de qualquer go/no-go.</p>'],
   ['Erro confiante fora da distribuição','<p>O aluno não sabe que não sabe. <b>Mitigação:</b> limiar de confiança com fallback ao professor (calibrado num conjunto de validação), alerta na taxa de encaminhamento (sobe quando a distribuição muda), amostra semanal rotulada por humanos e re-destilação com sementes novas.</p>'],
   ['Ruído e vício do professor','<p>O professor erra e repete padrões de frase. Sem filtro o aluno aprende os erros e um estilo que clientes reais não usam. <b>Mitigação:</b> dedup exato e por quase-duplicata, rótulo coerente com a fila pedida, amostra humana medindo o ruído restante, e sementes variadas.</p>'],
   ['Custo operacional escondido','<p>O aluno é mais um modelo para versionar, hospedar, monitorar e re-treinar quando o produto muda. A conta do equilíbrio deve incluir hospedagem fixa, fração de fallback e o custo de cada re-destilação, não só o preço por chamada.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual caminho preserva qualidade e custo? Pense antes de abrir.',itens:[
   ['Triagem em 6 filas, 2 milhões de chamados/mês, professor aberto rodando em casa, 5 mil exemplos rotulados.','Destilar com soft labels','Tarefa estreita, volume alto e acesso às probabilidades: soft labels rendem mais com poucos dados.'],
   ['Assistente que redige respostas longas e personalizadas, 30 mil chamadas/mês.','Usar o modelo grande direto','Tarefa aberta e volume baixo: aluno ficaria longe e não se pagaria.'],
   ['Professor por API que só devolve texto; gerar 50 mil exemplos é barato.','Destilar com rótulos duros','Sem probabilidades, o caminho é rótulo duro com mais dados e bom filtro.'],
   ['Extração de 3 campos de um formulário padronizado; o modelo pequeno com few-shot já bate a meta no teste.','Modelo pequeno pronto + prompt','Se já atinge a meta sem treino, destilar é custo sem ganho.'],
   ['Aluno pronto, mas a operadora vai lançar produtos novos todo trimestre.','Aluno + fallback ao professor','O fora da distribuição é certo; fallback e monitoramento mantêm a qualidade até a re-destilação.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'As contas, conferidas',head:['Caso','Conta','Resultado'],rows:[
  ['Softmax, logits do professor z = [5, 3, 1, −1], T = 1','exp(z)/Σ exp(z): 148,41 / 171,59; 20,09 / 171,59; …','[0,865; 0,117; 0,016; 0,002]'],
  ['Mesmos logits, T = 4','exp(z/4): 3,490; 2,117; 1,284; 0,779 (soma 7,670)','[0,455; 0,276; 0,167; 0,102]'],
  ['Aluno s = [3; 2,5; 1,5; 0], T = 4','exp(s/4) normalizado','q<sub>4</sub> = [0,329; 0,290; 0,226; 0,155]'],
  ['KL(p<sub>4</sub> ‖ q<sub>4</sub>) e T²·KL','Σ p·ln(p/q) = 0,0409; × 16','<b>0,655</b>'],
  ['Entropia cruzada no rótulo (classe 0, T = 1)','−ln q<sub>1</sub>[0] = −ln 0,532','<b>0,631</b>'],
  ['Perda total, α = 0,5','0,5·0,655 + 0,5·0,631','<b>0,643</b>'],
  ['Gradiente do termo suave no logit do aluno','T·(q<sub>4</sub> − p<sub>4</sub>)','[−0,505; 0,056; 0,234; 0,215]'],
  ['Equilíbrio, 1 mi/mês, P dedicado','1020 / (1000·(3 − 0,2) − 600) = 1020 / 2200','<b>0,46 mês</b>'],
  ['Equilíbrio, 300 mil/mês, P dedicado × sob demanda','1020 / (300·2,8 − 600) = 1020/240 ; 1020 / (300·2,1)','<b>4,25</b> × <b>1,62 meses</b>'],
  ['Volume mínimo, P dedicado, sem fallback','600 / (3 − 0,2) por mil','≈ <b>214 mil</b> chamados/mês']],nota:'Logaritmo natural. Softmax, KL, gradiente e equilíbrio conferidos por script (Python) e pelo painel do Lab. Custos em R$ ilustrativos.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Destilação × fine-tuning','Fine-tuning é o mecanismo (ajustar pesos com dados). Destilação é de onde vêm os alvos: das saídas de um professor. Dá para destilar com fine-tuning completo ou LoRA.'],
  ['Acurácia contra o professor × contra a verdade','Concordar 99% com o professor não diz quanto o aluno acerta. Meça os dois contra um teste rotulado por humanos.'],
  ['Temperatura no treino × na geração','Aqui T suaviza as distribuições na perda. A temperatura de amostragem que você usa para gerar textos diversos é outra decisão.'],
  ['Destilar × quantizar','Quantizar comprime o mesmo modelo (menos bits por peso). Destilar treina outro modelo, menor. Podem ser combinados.']]}],

passosCfg:{},
passos:[
 {titulo:'Destilar, passo a passo',intro:'Do teste real ao aluno em produção.',passos:fl([
  ['Separar o teste primeiro','Antes de gerar qualquer sintético, separe chamados reais, anonimizados e rotulados por humanos. Este é o juiz; nada dele entra no treino nem vira semente.',null],
  ['Gerar com o professor','Sementes por fila, perfil e canal. O professor escreve o chamado e classifica. Guarde a fila pedida para checar coerência depois.',CODE_GEN],
  ['Filtrar e descontaminar','Dedup exato e por quase-duplicata, rótulo coerente com o pedido, amostra humana para medir o ruído restante, remoção do que se parece com o teste.',CODE_FILT],
  ['Escolher o alvo','Com probabilidades do professor: soft labels com T e α escolhidos na validação. Só com texto: rótulos duros.',CODE_LOSS],
  ['Treinar o aluno','Mesmo cuidado do lab de Fine-tuning: validação, early stopping, baseline (o pequeno sem treino, com few-shot).',null],
  ['Medir no teste real','Aluno e professor no mesmo teste, por fila, com a meta definida antes. Só então decidir a troca.',null]],
  [{foco:['teste']},{foco:['ent','prof','sint'],caminho:['ent','prof','sint']},{foco:['filt'],caminho:['sint','filt']},{foco:['treino'],caminho:['filt','treino']},{foco:['treino','aluno'],caminho:['treino','aluno']},{foco:['aluno','teste'],caminho:['aluno','teste']}])},
 {titulo:'A conta do softmax com temperatura',intro:'Um chamado fictício: “A internet cai toda noite e ainda me cobraram a visita técnica”. Classes: conexão, cobrança, equipamento, cancelamento. Conferido por script.',passos:fl([
  ['Logits do professor','z = [5, 3, 1, −1]. Com T = 1, softmax dá [0,865; 0,117; 0,016; 0,002]: quase um rótulo duro.',null],
  ['Aquecer com T = 4','Divida os logits por T antes do softmax: [0,455; 0,276; 0,167; 0,102]. A classe certa continua em 1º; “cobrança” aparece como segunda hipótese forte.',null],
  ['Comparar com o aluno','Aluno s = [3; 2,5; 1,5; 0] dá q<sub>4</sub> = [0,329; 0,290; 0,226; 0,155]. KL(p<sub>4</sub> ‖ q<sub>4</sub>) = Σ p·ln(p/q) = 0,0409.',null],
  ['Por que multiplicar por T²','O gradiente de KL em relação a s<sub>i</sub> é (q<sub>i</sub> − p<sub>i</sub>)/T; com T² ele fica T·(q<sub>i</sub> − p<sub>i</sub>) e não some quando T cresce. T²·KL = 0,655.',null],
  ['Misturar com o rótulo','CE(y, q<sub>1</sub>) = −ln 0,532 = 0,631. Com α = 0,5: perda = 0,643. No Lab, mude T e veja a conta.',CODE_LOSS]],
  [{foco:['prof']},{foco:['prof','sint'],cfg:{T:4}},{foco:['aluno','treino']},{foco:['treino']},{foco:['treino','aluno']}])},
 {titulo:'Fora da distribuição e custo',intro:'O que acontece depois do deploy.',passos:fl([
  ['Tráfego muda','Produto novo: 1 em cada 5 chamados fala de algo que os sintéticos não cobriram. O aluno erra com confiança.',null],
  ['Fallback por confiança','Abaixo do limiar, o chamado sobe ao professor. Pega boa parte do fora da distribuição (80% no palco) e alguns difíceis da distribuição normal (6%).',null],
  ['Monitorar','Taxa de encaminhamento, acerto em amostra rotulada semanal, distribuição de filas. Taxa subindo é sinal para re-destilar com sementes novas.',null],
  ['Fechar a conta','Custo único (gerar, verificar, revisar, treinar) contra economia mensal, já descontando o fallback e a hospedagem.',CODE_EQ]],
  [{foco:['traf','aluno'],cfg:{ood:true,fb:false},caminho:['traf','aluno'],tipo:'mid'},{foco:['aluno','prof'],cfg:{ood:true,fb:true},caminho:['aluno','prof'],tipo:'mid'},{foco:['resp','prof'],cfg:{ood:true,fb:true}},{foco:['custo'],cfg:{ood:true,fb:true},caminho:['resp','custo']}])}],

cenarios:[
 {titulo:'Soft labels com o professor mudo',situacao:'O alvo é soft labels, mas o professor só devolve texto.',skill:'soft',setup:{soft:true,nI:2,logits:false},antes:{soft:false,nI:2,logits:false},rotulo:'ligar soft labels',pre:1200,
  q:'O aluno treinava com rótulos duros (5 mil exemplos). Ligamos “soft labels”, mas o professor é uma API que só devolve texto. O que acontece com o teste?',o:['Fica igual: sem probabilidades, o treino continua com rótulo duro','Cai, porque T confunde o aluno','Sobe uns 6 pontos'],a:0,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Teste real: ${f1(P.s.aval.real)}% (sem ganho de soft labels).`,why:'Soft labels exigem os logits ou probabilidades do professor. Sem eles, “ligar” no código não muda o alvo do treino.',erros:['Achar que soft label é uma opção de treino independente do professor.','Esquecer que APIs fechadas podem não expor probabilidades.']},
 {titulo:'Temperatura alta demais',situacao:'Soft labels com T = 10 e 5 mil exemplos.',skill:'soft',setup:{nI:2,T:10},rotulo:'T = 10',
  q:'Mesmo aluno, 5 mil exemplos, soft labels com T = 10 em vez de T = 4. O que esperar?',o:['Melhor que T = 4: mais conhecimento escuro','Pior que T = 4: a distribuição fica quase uniforme e o sinal de qual classe é a certa enfraquece','Igual'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Teste real com T = 10: ${f1(P.s.aval.real)}% (com T = 4 seria ${f1(treino(Object.assign({},P.cfg,{T:4})).real)}%).`,why:'T é hiperparâmetro. Com T muito alto, as probabilidades ficam parecidas e a diferença entre a classe certa e as outras quase some. Escolha T na validação.',erros:['Tratar T como “quanto maior, melhor”.']},
 {titulo:'Sintéticos sem filtro',situacao:'Todos os exemplos do professor vão direto para o treino.',skill:'dados',setup:{filtro:false},rotulo:'sem filtro',
  q:'Os 20 mil sintéticos vão direto ao treino, sem dedup nem checagem. O que aparece?',o:['O aluno fica melhor que o professor','Nada: o professor acerta 93%','Rótulos ruins em ~12% do treino e o aluno cai uns 5 pontos no teste real'],a:2,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Rótulos ruins: ${P.s.aval.ruido}%. Teste real: ${f1(P.s.aval.real)}%.`,why:'O professor erra e se repete. Erros viram “verdade” para o aluno; duplicatas pesam mais do que deveriam.',erros:['Confiar no professor sem medir o ruído.']},
 {titulo:'Teste do mesmo lote',situacao:'O teste foi sorteado do mesmo lote sintético.',skill:'vaza',setup:{vaza:true,soft:false,nI:2},rotulo:'teste vazado',
  q:'O aluno (rótulos duros, 5 mil exemplos) é avaliado num teste sorteado do mesmo lote sintético. A meta é 85%. O número relatado…',o:['Infla o resultado: o teste tem quase-duplicatas do treino; num teste real o aluno fica abaixo da meta','Subestima o aluno','É confiável, foi sorteado'],a:0,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Relatado ${f1(P.s.aval.rel)}% × real ${f1(P.s.aval.real)}%.`,why:'Sintéticos do mesmo gerador compartilham frases e estrutura. O aluno “lembra”, não generaliza. O juiz é um teste real separado antes de gerar.',erros:['Sortear o teste depois de gerar.','Rotular o teste com o próprio professor.']},
 {titulo:'Produto novo sem fallback',situacao:'20% do tráfego fala de um serviço que não existia nos sintéticos.',skill:'ood',setup:{ood:true},rotulo:'fora da distribuição',
  q:'O aluno tem 88,5% no teste. Um produto novo faz 20% dos chamados caírem fora da distribuição. O acerto em produção…',o:['Fica perto de 88,5%','Cai para perto de 79%: o aluno erra com confiança os chamados novos','Sobe, porque o aluno é robusto'],a:1,
  ate:P=>P.s.prod.req>=40,tempo:30,resultado:P=>`Acerto em produção: ${pct(prodAcc(P))} em ${P.s.prod.req} chamados.`,why:'Teste mede a distribuição do treino. Fora dela, 0,8·88,5 + 0,2·40 ≈ 78,8% (ilustrativo).',erros:['Usar o número do teste como garantia para qualquer tráfego.']},
 {titulo:'Fallback come a economia',situacao:'Produto novo, fallback ligado, 400 mil chamados/mês, hospedagem dedicada.',skill:'custo',setup:{ood:true,fb:true,vI:3},antes:{ood:true,fb:false,vI:3},rotulo:'ligar fallback',pre:1400,
  q:'Com 400 mil chamados/mês, sem fallback o equilíbrio é ~2 meses. Ligando o fallback (≈ 21% vai ao professor), o equilíbrio…',o:['Melhora, porque erra menos','Fica igual','Quase dobra: cada chamada encaminhada paga o professor e a economia mensal cai'],a:2,
  ate:P=>pronto(P),tempo:14,resultado:P=>{const k=custos(P.cfg);return `Economia ${rs(k.E)}/mês; equilíbrio ${f1(k.meses)} meses.`},why:'Economia/mês = 400·(3 − 0,2 − 0,208·3) − 600 ≈ R$ 270; 1020 / 270 ≈ 3,8 meses. Qualidade tem preço.',erros:['Calcular o equilíbrio sem a fração de fallback.']},
 {titulo:'Volume baixo, máquina dedicada',situacao:'200 mil chamados/mês, aluno P numa máquina dedicada.',skill:'custo',setup:{vI:1},rotulo:'200 mil/mês',
  q:'200 mil chamados/mês, aluno numa máquina dedicada com custo fixo de R$ 600/mês (ilustrativo). O aluno se paga?',o:['Não: 200·2,8 = 560 por mês não cobre os 600 fixos','Sim, em 2 meses','Sim, em menos de 1 mês'],a:0,
  ate:P=>pronto(P),tempo:14,resultado:P=>{const k=custos(P.cfg);return `Economia ${rs(k.E)}/mês: ${isFinite(k.meses)?f1(k.meses)+' meses':'nunca se paga'}.`},why:'Com custo fixo, existe volume mínimo: 600 / 2,8 por mil ≈ 214 mil/mês. Abaixo disso, hospedagem sob demanda ou ficar no professor.',erros:['Comparar só o preço por chamada e esquecer o custo fixo.']},
 {titulo:'O aluno que faz tudo',situacao:'O aluno também redige a resposta ao cliente.',skill:'quando',setup:{estreita:false},rotulo:'tarefa aberta',
  q:'Além da triagem, pedimos ao aluno P que redija a resposta ao cliente. No teste (mesma rubrica do professor):',o:['Fica a ~4 pontos do professor, como na triagem','Fica muito longe do professor: tarefa aberta exige o que o modelo pequeno não tem','Supera o professor'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Aluno ${f1(P.s.aval.real)}% × professor ${PROF}%.`,why:'Modelos pequenos vão bem em tarefas estreitas. Redação aberta exige conhecimento e generalidade que não cabem nele. Recorte: aluno faz a triagem, o professor redige.',erros:['Destilar o produto inteiro em vez da parte estreita.']}],

skills:[
 {id:'quando',nome:'Reconhecer quando um modelo pequeno basta',curto:'Quando basta',
  main:Q('Palco: o aluno faz triagem e também redige a resposta. Gap para o professor enorme. O que mudar primeiro?',['Usar o aluno M','Recortar: o aluno faz só a triagem (estreita) e o professor redige','Gerar mais sintéticos'],1,'Tarefa aberta é o limite do aluno; recorte a parte estreita.',
   {setup:{estreita:false},rotulo:'aluno faz tudo',ate:P=>pronto(P),tempo:14,resultado:P=>`Aluno ${f1(P.s.aval.real)}% × professor ${PROF}%.`}),
  nar:Q('Qual destas é a melhor candidata a um modelo pequeno destilado?',['Classificar chamados em 6 filas fixas, 1 milhão por mês','Escrever relatórios analíticos únicos','Chat geral sobre qualquer assunto'],0,'Estreita, estável, mensurável e com volume.'),
  devil:Q('“Se o aluno fica a 4 pontos do professor, melhor ficar no professor sempre.” Concorda?',['Não, aluno é sempre melhor','Sim, qualidade acima de tudo','Depende da meta: se 4 pontos estão dentro do limite combinado e o volume paga, a troca vale; se não, não'],2,'A decisão é meta de qualidade + conta de custo, não preferência.'),
  explica:'Um modelo pequeno basta quando a tarefa é <b>estreita</b> (poucas saídas possíveis, formato fixo), <b>estável</b> (não muda toda semana), <b>mensurável</b> (há teste real) e o <b>volume</b> paga o esforço. Tarefa aberta (redigir, raciocinar sobre o novo) fica longe do professor. A saída usual é recortar: o pequeno faz a parte estreita, o grande o resto.',
  reteste:Q('A tarefa muda toda semana (filas novas). Destilar é boa ideia?',['Sim','Provavelmente não: cada mudança exige re-gerar, re-filtrar e re-treinar','Só com soft labels'],1,'Instabilidade multiplica o custo único.'),
  tarefa:{texto:'O aluno faz triagem + redação. Deixe o aluno a <b>no máximo 5 pontos</b> do professor no teste real e com <b>equilíbrio ≤ 6 meses</b>, com o volume de 400 mil/mês.',setup:{estreita:false,vI:3},restricao:c=>c.vI===3&&!c.vaza,
   check:P=>pronto(P)&&PROF-P.s.aval.real<=5&&custos(P.cfg).meses<=6,dica:'Qual parte do trabalho é estreita o suficiente para um modelo pequeno?',ok:'Recortada a tarefa, o aluno fica perto do professor onde importa e se paga; o professor continua com a parte aberta.'}},
 {id:'soft',nome:'Rótulos duros × soft labels com temperatura',curto:'Soft labels',
  main:Q('Aluno P, 5 mil exemplos, rótulos duros: 76% no teste. O professor é aberto (logits disponíveis). O que mais ajuda sem gerar mais dados?',['Soft labels com T = 1','Aumentar as épocas','Treinar com soft labels numa temperatura intermediária'],2,'Com T = 1 a distribuição é quase one-hot; T intermediária expõe as classes vizinhas.',
   {setup:{soft:false,nI:2},rotulo:'rótulos duros',ate:P=>pronto(P),tempo:14,resultado:P=>`Teste real: ${f1(P.s.aval.real)}%.`}),
  nar:Q('Logits [5, 3, 1, −1]. O que acontece com a 2ª probabilidade quando T vai de 1 para 4?',['Fica igual','Cai de 0,117 para 0,05','Sobe de 0,117 para 0,276'],2,'Dividir por T aproxima os logits; a distribuição achata.'),
  devil:Q('“Então T = 10: mais conhecimento escuro ainda.” Concorda?',['Sim','Não: T alto demais deixa tudo quase uniforme e o sinal de qual é a classe certa some; escolha T na validação','Sim, se α = 1'],1,'Com T = 10, os logits viram [0,5; 0,3; 0,1; −0,1]: diferenças pequenas.'),
  explica:'Soft label = softmax(z/T) do professor. T = 1 é quase o rótulo duro; T maior revela semelhanças entre classes. A perda combina α·T²·KL(p<sub>T</sub> ‖ q<sub>T</sub>) com (1 − α)·CE no rótulo; o T² mantém o gradiente na mesma escala. Exige logits ou probabilidades do professor. T e α são hiperparâmetros.',
  reteste:Q('Por que o termo KL é multiplicado por T²?',['Porque o gradiente do termo suave encolhe com 1/T²; T² devolve a escala','Para normalizar a soma das probabilidades','Para punir mais o aluno'],0,'Derivada de T²·KL no logit: T·(q − p).'),
  tarefa:{texto:'Aluno <b>P</b>, no máximo <b>5 mil</b> exemplos. Leve o teste real a <b>≥ 82%</b>.',setup:{soft:false,nI:2,T:1},restricao:c=>!c.medio&&c.nI<=2&&!c.vaza,
   check:P=>pronto(P)&&P.s.aval.real>=82,dica:'O professor sabe mais do que a classe que escolheu. E a temperatura certa não é a menor nem a maior.',ok:'Soft labels numa T intermediária dão ao aluno a forma da distribuição do professor: mais sinal por exemplo, sem gerar mais dados.'}},
 {id:'dados',nome:'Gerar sintéticos com o professor e filtrar',curto:'Sintéticos',
  main:Q('Os sintéticos vão direto ao treino. O teste real caiu para ~83,5%. O que falta?',['Trocar o aluno por M','Mais épocas','Filtrar: dedup, checar rótulo, revisar amostra'],2,'O professor erra e se repete; sem filtro o erro vira alvo.',
   {setup:{filtro:false},rotulo:'sem filtro',ate:P=>pronto(P),tempo:14,resultado:P=>`Rótulos ruins ${P.s.aval.ruido}%; teste ${f1(P.s.aval.real)}%.`}),
  nar:Q('Qual destas checagens pega um rótulo errado do professor?',['Dedup exato','Rótulo coerente com a fila pedida na semente + amostra humana','Contar tokens'],1,'Dedup tira repetição; coerência e amostra humana medem o erro.'),
  devil:Q('“O professor acerta 93%, filtrar é desperdício.” Concorda?',['Não: 7% de erro vira verdade para o aluno, e quase-duplicatas pesam mais; o filtro custa pouco perto do ganho','Sim, se gerar o dobro','Sim'],0,'Gerar o dobro dobra os erros também.'),
  explica:'Sintéticos: sementes variadas (fila, perfil, canal, tamanho). Filtro: dedup exato e por quase-duplicata, rótulo coerente com o que foi pedido, amostra humana que mede o ruído restante e descontaminação contra o teste. O filtro tem custo (verificação e revisão) que entra na conta do equilíbrio.',
  reteste:Q('Para que serve a amostra humana do filtro?',['Para gerar mais sementes','Para treinar','Para medir o ruído que sobrou e decidir se o lote serve'],2,'Sem medir, você não sabe se o filtro funcionou.'),
  tarefa:{texto:'Leve os <b>rótulos ruins a ≤ 3%</b> e o <b>teste real a ≥ 87%</b>, sem mexer no teste.',setup:{filtro:false},restricao:c=>!c.vaza,
   check:P=>pronto(P)&&P.s.aval.ruido<=3&&P.s.aval.real>=87,dica:'Um aluno maior não corrige rótulos errados.',ok:'Com o filtro, o aluno aprende o que o professor acerta, não os erros e repetições dele.'}},
 {id:'vaza',nome:'Conjunto de avaliação separado e vazamento',curto:'Vazamento',
  main:Q('O teste foi sorteado do mesmo lote sintético e diz 85%: bate a meta. Você aprova a troca?',['Sim','Não: meço antes num teste real, separado antes de gerar, rotulado por humanos','Sim, se o professor concordar'],1,'Quase-duplicatas do treino inflam o número.',
   {setup:{vaza:true,soft:false,nI:2},rotulo:'teste vazado',ate:P=>pronto(P),tempo:14,resultado:P=>`Relatado ${f1(P.s.aval.rel)}% × real ${f1(P.s.aval.real)}%.`}),
  nar:Q('Por que um teste sorteado do lote sintético vaza mesmo sem exemplos idênticos?',['Porque o mesmo gerador produz frases e estruturas quase iguais: o aluno reconhece em vez de generalizar','Porque é pequeno','Não vaza'],0,'Vazamento inclui quase-duplicatas.'),
  devil:Q('“Usar o professor para rotular o teste é ok: ele é melhor que o aluno.” Concorda?',['Sim, com T alto','Sim','Não: aí você mede concordância com o professor, não acerto; os erros dele viram gabarito'],2,'O juiz precisa ser independente do professor.'),
  explica:'Separe o teste <b>antes</b> de gerar: chamados reais, anonimizados, rotulados por humanos. Nada dele vira semente. Depois de gerar, rode a descontaminação (sobreposição de n-gramas ou similaridade) entre treino e teste. Meça aluno e professor no mesmo teste.',
  reteste:Q('Qual ordem evita vazamento?',['Gerar, sortear teste, treinar','Separar teste real, gerar, descontaminar, treinar, medir','Treinar, gerar teste'],1,'O teste nasce antes e fica fora do gerador.'),
  tarefa:{texto:'Prove com número honesto que o aluno atinge <b>≥ 85%</b>: relatado igual ao real.',setup:{vaza:true,soft:false,nI:2},
   check:P=>pronto(P)&&P.s.aval.rel===P.s.aval.real&&P.s.aval.real>=85,dica:'Primeiro conserte a régua. Depois veja se o aluno realmente chega lá.',ok:'Teste real e separado, e um aluno que bate a meta nele: agora o número sustenta a decisão.'}},
 {id:'ood',nome:'O que se perde fora da distribuição',curto:'Fora da dist.',
  main:Q('Produto novo: 20% dos chamados fora da distribuição. Acerto em produção ~79%. O que protege a qualidade sem re-treinar já?',['Baixa confiança vai ao professor','Mais temperatura','Aluno M'],0,'Re-treino leva tempo; o fallback age agora.',
   {setup:{ood:true},rotulo:'produto novo',ate:P=>P.s.prod.req>=40,tempo:30,resultado:P=>`Produção: ${pct(prodAcc(P))}.`}),
  nar:Q('Por que o aluno erra “com confiança” fora da distribuição?',['Porque T está alto','Porque é pequeno e nunca viu esse tipo de entrada: escolhe a fila conhecida mais parecida','Porque o professor errou'],1,'Sem ter visto, ele não tem como saber que não sabe.'),
  devil:Q('“Com fallback por confiança, OOD está resolvido.” Concorda?',['Sim','Não: a confiança do aluno pega só parte (80% no palco); falta monitorar a taxa de encaminhamento e re-destilar','Sim, se o limiar for alto'],1,'Fallback é mitigação; re-destilar com sementes novas é a correção.'),
  explica:'O teste mede a distribuição do treino. Fora dela, o aluno estreito erra e muitas vezes com confiança alta. Mitigação: fallback por limiar de confiança (calibrado), alerta na taxa de encaminhamento, amostra rotulada periódica, re-destilação. O fallback custa: cada chamada encaminhada paga o professor.',
  reteste:Q('Qual sinal de produção indica que a distribuição mudou?',['Taxa de encaminhamento ao professor subindo','Menos tokens','Latência menor'],0,'Mais baixa confiança = entradas novas.'),
  tarefa:{texto:'Com o produto novo no ar (tráfego fora da distribuição), leve o <b>acerto em produção a ≥ 85%</b> em pelo menos 40 chamados.',setup:{ood:true},restricao:c=>c.ood&&!c.vaza,
   check:P=>pronto(P)&&P.s.prod.req>=40&&prodAcc(P)>=.85,dica:'O aluno não precisa responder tudo sozinho.',ok:'Baixa confiança sobe para o professor: o usuário recebe a resposta boa, e a taxa de encaminhamento vira o alarme para re-destilar.'}},
 {id:'custo',nome:'Custo de treino × custo de inferência',curto:'Equilíbrio',
  main:Q('300 mil chamados/mês, aluno P dedicado (R$ 600 fixos). Equilíbrio 4,25 meses. O que mais encurta o prazo sem perder qualidade?',['Tirar o filtro','Gerar menos exemplos','Hospedagem sob demanda: sem custo fixo, mesmo pagando mais por chamada'],2,'Com volume moderado, o custo fixo domina.',
   {setup:{vI:2},rotulo:'300 mil/mês',ate:P=>pronto(P),tempo:14,resultado:P=>{const k=custos(P.cfg);return `Economia ${rs(k.E)}/mês; ${f1(k.meses)} meses.`}}),
  nar:Q('Economia/mês = V/1000·(c<sub>prof</sub> − c<sub>aluno</sub> − f·c<sub>prof</sub>) − fixo. Com V = 300 mil, 3 − 0,2 e fixo 600, quanto dá?',['R$ 840','R$ 240','R$ 600'],1,'300·2,8 = 840; 840 − 600 = 240.'),
  devil:Q('“Aluno custa R$ 0,20 por mil e o professor R$ 3: destilar sempre compensa.” Concorda?',['Não: há custo único, custo fixo, fallback e re-treino; abaixo de um volume mínimo nunca se paga','Sim, a partir de 1 mês','Sim, é 15× mais barato'],0,'Preço por chamada é só uma parcela.'),
  explica:'Meses até o equilíbrio = custo único / economia mensal. Custo único = gerar + verificar + revisar + treinar. Economia = volume × (preço do professor − preço do aluno − fração de fallback × preço do professor) − custo fixo. Se a economia é ≤ 0, não há equilíbrio. Volume mínimo = fixo / margem por chamada. Some o custo de cada re-destilação quando a tarefa muda.',
  reteste:Q('Volume mínimo com fixo R$ 600 e margem R$ 2,8 por mil?',['≈ 2,1 mi/mês','≈ 214 mil/mês','≈ 21 mil/mês'],1,'600 / 2,8 = 214,3 mil.'),
  tarefa:{texto:'Volume fixo em <b>300 mil/mês</b>. Faça o aluno se pagar em <b>≤ 3 meses</b> mantendo o <b>teste real ≥ 86%</b>.',setup:{vI:2},restricao:c=>c.vI===2&&!c.vaza,
   check:P=>pronto(P)&&P.s.aval.real>=86&&custos(P.cfg).meses<=3,dica:'Em 300 mil chamados, qual parcela da conta pesa mais: a variável ou a fixa?',ok:'Sem custo fixo, a economia mensal sobe de R$ 240 para R$ 630 e o equilíbrio cai para ~1,6 mês, sem tocar na qualidade.'}}],

diagnostico:[
 Q('Qual tarefa tem mais chance de funcionar com um modelo pequeno destilado?',['Redigir respostas livres','Classificar chamados em filas fixas','Conversa aberta sobre qualquer tema','Não sei'],1,'',{skill:'quando'}),
 Q('Logits [5, 3, 1, −1]. Aumentar a temperatura de 1 para 4 faz a distribuição…',['Ficar mais achatada','Não mudar','Ficar mais concentrada','Não sei'],0,'',{skill:'soft'}),
 Q('O teste do aluno foi sorteado do mesmo lote sintético do treino. O número é…',['Provavelmente baixo','Confiável','Provavelmente inflado','Não sei'],2,'',{skill:'vaza'}),
 Q('Fixo R$ 600/mês e margem R$ 2,8 por mil chamadas. Volume mínimo para se pagar?',['≈ 21 mil','≈ 214 mil','≈ 2 milhões','Não sei'],1,'',{skill:'custo'}),
 Q('Um produto novo muda 20% dos chamados. O aluno…',['Tende a errar com confiança nesses casos','Passa a pedir ajuda sozinho','Acerta igual ao teste','Não sei'],0,'',{skill:'ood'})],

final:{pergunta:Q('Palco: aluno M fazendo triagem + redação, rótulos duros, 5 mil exemplos sem filtro, teste sorteado do lote, produto novo no ar sem fallback, 400 mil/mês dedicado. O que precisa mudar para trocar o professor com segurança?',['Só o fallback','Só ligar soft labels','Recortar para triagem, soft labels com T intermediária e dados suficientes, filtro, teste real, fallback por confiança, e um aluno/hospedagem que feche a conta','Só trocar a hospedagem'],2,'Cada problema tem causa própria: tarefa, alvo, dados, régua, distribuição e custo.',
  {setup:{estreita:false,medio:true,soft:false,T:1,nI:2,filtro:false,vaza:true,ood:true,fb:false,nuvem:false,vI:3},rotulo:'troca a consertar',tempo:6}),
 tarefa:{texto:'Com o produto novo no ar e 400 mil chamados/mês: <b>teste real ≥ 88%</b> (relatado = real), <b>acerto em produção ≥ 85%</b> em 40+ chamados e <b>equilíbrio ≤ 4 meses</b>.',
  setup:{estreita:false,medio:true,soft:false,T:1,nI:2,filtro:false,vaza:true,ood:true,fb:false,nuvem:false,vI:3},restricao:c=>c.ood&&c.vI===3,
  check:P=>{if(!pronto(P))return false;const a=P.s.aval;return a.rel===a.real&&a.real>=88&&P.s.prod.req>=40&&prodAcc(P)>=.85&&custos(P.cfg).meses<=4},
  dica:'Vá por camadas: o que o aluno faz? com que alvo e dados? medido como? o que acontece com o que ele não conhece? e a conta fecha com esse aluno?',
  ok:'Tarefa recortada, soft labels, dados filtrados, teste honesto, fallback para o desconhecido e um aluno que se paga: a troca preserva a qualidade e fecha a conta.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · 97% no teste, 81% na rua','<p><b>Contexto.</b> Um time destilou um classificador de intenções e comemorou 97% no teste. Em produção, a amostra semanal rotulada dava 81%. <b>Causa.</b> O teste tinha sido sorteado do lote sintético: frases do mesmo gerador. <b>Correção.</b> Teste real rotulado por humanos, separado antes de gerar, e descontaminação por n-gramas. <b>Aprendizado.</b> O juiz não pode sair da mesma fonte do treino.</p>'],
  ['Case 2 · O aluno que economizava e não pagava','<p><b>Contexto.</b> Preço por chamada 10× menor, e mesmo assim a fatura subiu. <b>Causa.</b> Volume de 150 mil/mês numa GPU dedicada sempre ligada. <b>Correção.</b> Hospedagem sob demanda até o volume passar do mínimo, e conta do equilíbrio no ADR. <b>Aprendizado.</b> Custo fixo cria volume mínimo.</p>'],
  ['Case 3 · O lançamento que ninguém contou ao modelo','<p><b>Contexto.</b> Um serviço novo foi lançado; o aluno passou a jogar esses chamados na fila “cobrança”, com alta confiança. <b>Detecção.</b> A taxa de encaminhamento ao professor não mudou (o aluno estava confiante), mas a amostra rotulada caiu. <b>Correção.</b> Monitorar distribuição de filas e amostra rotulada, não só confiança; re-destilar com sementes do produto novo. <b>Aprendizado.</b> Confiança mal calibrada esconde OOD.</p>'],
  ['Case 4 · Soft labels que não chegaram','<p><b>Contexto.</b> O código dizia “destilação com KL”, mas o professor era uma API que devolvia só texto; a perda recebia distribuições one-hot montadas a partir do texto. <b>Efeito.</b> Era rótulo duro com outro nome. <b>Aprendizado.</b> Confirme o que o professor realmente expõe antes de prometer ganho de soft labels.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Destilar a tarefa aberta inteira','Aluno longe do professor','Recortar a parte estreita'],
   ['Teste do mesmo lote sintético','Número alto, produção baixa','Teste real separado + descontaminação'],
   ['Teste rotulado pelo professor','Mede concordância, não acerto','Rótulo humano no teste'],
   ['Sem filtro nos sintéticos','Aluno aprende erros e repetições','Dedup, coerência, amostra humana'],
   ['T escolhido no chute','Ganho pequeno ou nenhum','T e α na validação'],
   ['Conta só com preço por chamada','Fatura sobe','Incluir fixo, fallback e re-treino']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Aluno maior','Mais perto do professor','Treino, hospedagem e latência maiores'],['Mais sintéticos','Teste sobe (com retorno decrescente)','Geração e verificação'],['Filtro','Menos ruído','Verificação e revisão humana'],['Fallback','Qualidade fora da distribuição','Economia cai na proporção f'],['Hospedagem dedicada','Preço por chamada baixo','Custo fixo e volume mínimo']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Explique soft labels e o papel da temperatura.',partes:[['Resposta.','O aluno imita a distribuição softmax(z/T) do professor. T > 1 achata e expõe semelhanças entre classes. A perda combina α·T²·KL(p<sub>T</sub> ‖ q<sub>T</sub>) e (1 − α)·CE no rótulo; T² mantém a escala do gradiente.'],['Armadilha.','Dizer que T alto é sempre melhor, ou esquecer que é preciso ter acesso aos logits.','mid']]},
   {q:'Como você avalia um aluno destilado?',partes:[['Resposta.','Teste real, rotulado por humanos, separado antes de gerar e descontaminado; aluno e professor no mesmo teste, por classe; meta definida antes; depois, amostra periódica em produção e taxa de fallback.']]},
   {q:'Quando você NÃO destilaria?',partes:[['Resposta.','Volume abaixo do mínimo, tarefa aberta ou instável, sem teste real, ou quando o pequeno com prompt já atinge a meta. Também quando os termos de uso do professor ou a licença não permitem.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: calcule softmax com T e a KL para logits que eu der e compare com o painel do Lab.','Falhas: liste o que você olharia quando o aluno vai bem no teste e mal em produção.','Arquiteto: desenhe o pipeline de destilação com teste real, filtro, fallback e o ADR com a conta de equilíbrio.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Professor e aluno · tarefa estreita · softmax · teste real'],['Dependentes','Soft labels e T · KL e T² · sintéticos e filtro · vazamento'],['Avançados','Fallback por confiança · ponto de equilíbrio · re-destilação · destilação por sequência'],['Labs relacionados','Fine-tuning e Evals (antes) · Tokenização e custo · Roteamento e cascata e Quantização (depois)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Professor','Modelo maior cujas saídas viram alvo de treino.'],['Aluno','Modelo menor treinado para imitar o professor numa tarefa.'],['Logit','Valor antes do softmax.'],['Temperatura T','Divisor dos logits; T > 1 achata a distribuição.'],['Soft labels','Distribuição de probabilidades do professor usada como alvo.'],['KL','Divergência de Kullback-Leibler: Σ p·ln(p/q).'],['OOD','Fora da distribuição do treino.'],['Descontaminação','Remover do treino o que se parece com o teste.'],['Ponto de equilíbrio','Momento em que a economia acumulada paga o custo único.']]},
 {tipo:'lista',titulo:'Referências',itens:['Hinton, Vinyals e Dean, “Distilling the Knowledge in a Neural Network” (2015): soft labels, temperatura e o fator T²','Buciluǎ, Caruana e Niculescu-Mizil, “Model Compression” (2006): treinar modelo menor com rótulos de um maior','Kim e Rush, “Sequence-Level Knowledge Distillation” (2016): destilação por sequência','Sanh et al., “DistilBERT” (2019): destilação de um modelo de linguagem','Documentação do PyTorch: <code>torch.nn.functional.kl_div</code> e <code>cross_entropy</code>']}]
};

/* ---------- Lab livre: softmax com temperatura e KL, com o T atual ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const Z=[5,3,1,-1],S=[3,2.5,1.5,0],CL=['conexão','cobrança','equipam.','cancelam.'];
 const sm=(v,T)=>{const e=v.map(x=>Math.exp(x/T)),s=e.reduce((a,b)=>a+b,0);return e.map(x=>x/s)};
 const f=(v,d)=>v.toFixed(d).replace('.',',');
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const c=palco.cfg,key=JSON.stringify(c);if(key===prev)return;prev=key;const T=c.T,p=sm(Z,T),q=sm(S,T),q1=sm(S,1);
  const kl=p.reduce((a,pi,i)=>a+pi*Math.log(pi/q[i]),0),ce=-Math.log(q1[0]),k=custos(c);
  const L=['chamado: "A internet cai toda noite e ainda me cobraram a visita"','T = '+T+'   professor z = [5, 3, 1, -1]   aluno s = [3, 2.5, 1.5, 0]','','classe       p_T (prof.)  q_T (aluno)  p*ln(p/q)'];
  CL.forEach((n,i)=>L.push(n.padEnd(13)+f(p[i],3).padEnd(13)+f(q[i],3).padEnd(13)+f(p[i]*Math.log(p[i]/q[i]),4)));
  L.push('','KL(p_T || q_T) = '+f(kl,4),'T² · KL        = '+f(T*T*kl,4),'CE(y, q_1)     = -ln '+f(q1[0],3)+' = '+f(ce,4),'perda (a = 0,5) = '+f(.5*T*T*kl+.5*ce,4),
   ...((c.soft&&c.logits)?[]:['(no palco o alvo é rótulo duro: só o termo CE entra no treino)']),
   '','equilíbrio: '+Math.round(k.C)+' / ('+(k.V/1000)+' × '+f(k.porMil,3)+' − '+k.host+') = '+(isFinite(k.meses)?f(k.meses,2)+' meses':'nunca (economia ≤ 0)'));
  out.replaceChildren(codeBlock(L.join('\n')))};
 box.append(H('h3',null,'A conta com o T atual'),H('p','muted','Logits fictícios; logaritmo natural. Mesmos valores do script em “As contas, conferidas” para T = 4.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},400)};
})();
