/* Tema: pipeline de extração de documentos em produção — classificar o tipo, PDF digital × escaneado (camada de texto),
   OCR clássico × modelo de visão × híbrido, layout (tabelas, colunas, rodapé), extração para schema com confiança por campo,
   validação cruzada (dígito verificador de CNPJ/CPF, soma, datas), revisão humana por limiar, métricas por campo,
   custo e vazão em lote, e dados pessoais (PII) nos logs. */
(function(){
/* Q gira as alternativas de forma determinística para a resposta certa não ficar sempre na mesma posição
   ("Não sei", quando existe, continua por último). */
let qn=0;
const Q=(q,o,a,why,x)=>{const fixo=o[o.length-1]==='Não sei'?1:0,n=o.length-fixo,k=(qn++*2+1)%n;
 const giro=o.slice(0,n).map((_,i)=>o[(i+k)%n]).concat(o.slice(n));
 return Object.assign({q,o:giro,a:(a-k+n)%n,why},x||{})};

/* ---------- Números ILUSTRATIVOS da simulação ----------
   Não são preços, limites nem desempenho de nenhum motor de OCR ou modelo. UC = unidade de custo fictícia.
   O que importa é a forma da regra: camada de texto é quase grátis; OCR é barato e local; visão é cara, lenta
   e limitada em chamadas simultâneas; revisão humana custa mais que qualquer máquina. */
const CYC=1.1;                 // um documento novo a cada 1,1 s simulado
const UC={cl:0.1,txt:0.05,ocr:1,vis:10,lay:0.5,rev:40};   // custo por documento (UC, ilustrativo)
const LT={cl:0.05,txt:0.1,ocr:1.5,lay:0.3,vis:8};          // segundos por documento (ilustrativo)
const LIMV=2;                  // chamadas simultâneas de visão permitidas pelo contrato (ilustrativo)
const SLA=30;                  // meta de produto: lote de 1.000 documentos em até 30 min
const CUSTOMAX=15000;          // meta de produto: até 15.000 UC por 1.000 documentos (inclui revisão humana)

/* ---------- O lote fictício: 10 documentos que se repetem em ciclo ----------
   origem: dig (PDF gerado por sistema, tem camada de texto), esc (escaneado: imagem dentro do PDF), foto (celular).
   lay: simples, tabela (itens + subtotal no rodapé de cada página), colunas (duas colunas com datas lado a lado).
   ocr/vis/borrado: o campo em que aquele leitor erra neste documento. */
const DOCS=[
 {id:'F-101',tipo:'fatura',origem:'dig',lay:'simples'},
 {id:'F-102',tipo:'fatura',origem:'dig',lay:'tabela'},
 {id:'F-103',tipo:'fatura',origem:'esc',lay:'simples'},
 {id:'F-104',tipo:'fatura',origem:'esc',lay:'tabela'},
 {id:'F-105',tipo:'fatura',origem:'foto',lay:'simples'},
 {id:'C-201',tipo:'ficha',origem:'dig',lay:'colunas'},
 {id:'F-106',tipo:'fatura',origem:'esc',lay:'colunas',vis:'cnpj'},
 {id:'C-202',tipo:'ficha',origem:'esc',lay:'simples'},
 {id:'F-107',tipo:'fatura',origem:'esc',lay:'simples',ocr:'cnpj'},
 {id:'F-108',tipo:'fatura',origem:'foto',lay:'tabela',borrado:'total'}];
const CAMPOS={fatura:['cnpj','data','total'],ficha:['cnpj','data','cpf']};
const NOMEF={cnpj:'CNPJ',data:'Data',total:'Total',cpf:'CPF'};
const ORIG={dig:'PDF digital',esc:'escaneado',foto:'foto'};
const LEITOR=['OCR clássico','modelo de visão','híbrido (OCR → visão)'];
const ROTA={texto:'camada de texto','ocr':'OCR','visao':'visão','hib-ocr':'híbrido: só OCR','hib-vis':'híbrido: OCR + visão'};
const n0=v=>Math.round(v).toLocaleString('pt-BR');
const pc=v=>v==null?'—':Math.round(v*100)+'%';
const min=s=>Math.round(s/60);

/* leitura de um campo por OCR (ou pela camada de texto, que erra igual quando o layout é ignorado) */
function leOCR(c,d,f,texto){
 const alta=texto?99:96;
 if(!texto&&d.origem==='foto')return {ok:false,conf:{cnpj:52,data:48,total:45,cpf:50}[f],val:f==='data'?'data':(f==='cnpj'||f==='cpf')?'dv':(f==='total'&&d.lay==='tabela')?'soma':null,mot:'foto inclinada e com sombra: o OCR troca caracteres'};
 if(!c.layout&&d.lay==='tabela'&&f==='total')return {ok:false,conf:alta,val:'soma',mot:'sem análise de layout, o subtotal do rodapé virou o total'};
 if(!c.layout&&d.lay==='colunas'&&f==='data')return {ok:false,conf:alta,val:null,mot:'sem análise de layout, leu a data da coluna vizinha'};
 if(!texto&&d.ocr===f)return {ok:false,conf:93,val:'dv',mot:'o OCR leu 333 como 383 no CNPJ'};
 return {ok:true,conf:texto?99:d.origem==='dig'?97:95};
}
/* leitura por modelo de visão: entende tabela e coluna sozinho; a confiança é autodeclarada e fica sempre em 90 */
function leVis(c,d,f){
 if(d.vis===f)return {ok:false,conf:90,val:'dv',mot:'o modelo trocou um dígito ao copiar o CNPJ'};
 if(d.borrado===f)return {ok:false,conf:90,val:d.lay==='tabela'?'soma':null,mot:'total borrado: o modelo preencheu um valor plausível'};
 return {ok:true,conf:90};
}
function rota(c,d){
 if(c.camada&&d.origem==='dig')return 'texto';
 if(c.leitor===0)return 'ocr';
 if(c.leitor===1)return 'visao';
 return (d.origem==='foto'||(d.lay!=='simples'&&!c.layout))?'hib-vis':'hib-ocr';
}
function leCampo(c,d,f,r){
 if(r==='texto')return leOCR(c,d,f,true);
 if(r==='ocr'||r==='hib-ocr')return leOCR(c,d,f,false);
 if(r==='visao')return leVis(c,d,f);
 const v=leVis(c,d,f),o=leOCR(c,d,f,false);          // híbrido: compara visão com OCR
 if(v.ok&&o.ok)return {ok:true,conf:97};
 if(v.ok)return {ok:true,conf:85};
 if(o.ok)return {ok:false,conf:50,val:v.val,mot:v.mot+' (OCR discorda: confiança baixa)'};
 return {ok:false,conf:40,val:v.val,mot:v.mot+' (OCR também ilegível)'};
}

/* ---------- modelo determinístico: a configuração decide o destino de cada campo ---------- */
function calcDoc(c,d){
 const r=rota(c,d),ouro=CAMPOS[d.tipo],schema=c.classifica?ouro:CAMPOS.fatura,campos=[];
 for(const f of schema){
  let x;
  if(!ouro.includes(f)){const confRota={texto:99,ocr:95,'hib-ocr':95,visao:90,'hib-vis':97}[r];
   x={ok:false,conf:confRota,val:null,mot:'ficha lida com o schema de fatura: o capital social virou “total a pagar”',espurio:true}}
  else x=leCampo(c,d,f,r);
  const pegoVal=c.valida&&!x.ok&&!!x.val,pegoLim=x.conf<c.limiar;
  x.f=f;x.flag=pegoVal?'val':pegoLim?'lim':null;x.dest=x.flag?'rev':'auto';
  campos.push(x)}
 const falta=ouro.filter(f=>!schema.includes(f));
 const rev=campos.some(x=>x.dest==='rev'),erros=campos.filter(x=>x.dest==='auto'&&!x.ok).length;
 const lay=c.layout&&r!=='visao'?1:0;
 let custo=(c.classifica?UC.cl:0),loc=(c.classifica?LT.cl:0),vis=0;
 if(r==='texto'){custo+=UC.txt+lay*UC.lay;loc+=LT.txt+lay*LT.lay}
 else if(r==='ocr'||r==='hib-ocr'){custo+=UC.ocr+lay*UC.lay;loc+=LT.ocr+lay*LT.lay}
 else if(r==='visao'){custo+=UC.vis;vis=LT.vis}
 else{custo+=UC.ocr+lay*UC.lay+UC.vis;loc+=LT.ocr+lay*LT.lay;vis=LT.vis}
 if(rev)custo+=UC.rev;
 const pii=d.tipo==='ficha'&&!c.mascara;
 return {id:d.id,d,rota:r,campos,falta,rev,erros,pii,custo,loc,vis,res:erros?'fail':rev?'mid':'ok'};
}
const chave=c=>['classifica','camada','leitor','layout','valida','limiar','mascara','par'].map(k=>String(c[k])).join('|');
let cacheK='',cacheV=null;
function lote(c){const k=JSON.stringify(c);if(k===cacheK)return cacheV;
 const docs=DOCS.map(d=>calcDoc(c,d));
 const sLoc=docs.reduce((a,x)=>a+x.loc,0),sVis=docs.reduce((a,x)=>a+x.vis,0);
 const tempo=100*(sLoc/c.par+sVis/Math.min(c.par,LIMV));
 cacheV={docs,tempo,custo:100*docs.reduce((a,x)=>a+x.custo,0),rev:docs.filter(x=>x.rev).length,erros:docs.reduce((a,x)=>a+x.erros,0),
  falta:docs.reduce((a,x)=>a+x.falta.length,0),pii:docs.filter(x=>x.pii).length,visDocs:docs.filter(x=>x.vis>0).length,m:metricas(docs)};
 cacheK=k;return cacheV}

/* métricas por campo: G = campos no gabarito, E = lidos certos (antes do limiar), A = gravados sem humano, AC = gravados certos */
function metricas(hist){const m={};for(const f of ['cnpj','data','total','cpf'])m[f]={G:0,E:0,A:0,AC:0};
 let G=0,AC=0,A=0,maxErr=null,minOk=null;
 for(const h of hist){for(const f of CAMPOS[h.d.tipo]){m[f].G++;G++}
  for(const x of h.campos){const k=m[x.f];if(!x.espurio&&x.ok)k.E++;
   if(x.dest==='auto'){k.A++;A++;if(x.ok){k.AC++;AC++}}
   if(x.ok)minOk=minOk==null?x.conf:Math.min(minOk,x.conf);else maxErr=maxErr==null?x.conf:Math.max(maxErr,x.conf)}}
 for(const f in m){const k=m[f];k.prec=k.A?k.AC/k.A:null;k.rec=k.G?k.AC/k.G:null;k.exa=k.G?k.E/k.G:null}
 return {m,cob:G?AC/G:null,prec:A?AC/A:null,maxErr,minOk}}

function registra(P,r){const s=P.s;s.n++;s.last=r;s.hist.push(r);if(s.hist.length>20)s.hist.shift();
 if(r.erros)P.count('erros',r.erros);if(r.rev)P.count('rev');if(r.pii)P.count('pii');
 P.count('docs');P.win('docs',r.res);
 P.log(r.erros?'gravado-com-erro':r.rev?'revisao-humana':'gravado',{doc:r.id,rota:r.rota,campos:r.campos.map(x=>x.f+':'+(x.ok?'ok':'errado')+'@'+x.conf+'→'+x.dest).join(' ')});
 P.flash(r.erros?'sis':r.rev?'rev':'sis',r.res==='ok'?'on':r.res==='mid'?'mid':'alert')}

function documento(P){const c=P.cfg,d=DOCS[P.s.i%DOCS.length];P.s.i++;const r=calcDoc(c,d);r.k=chave(c);P.s.atual=r;
 const lido=r.campos.every(x=>x.ok)?'ok':'mid';
 const fim=()=>P.send('extrai','valida',lido,()=>{
   P.send('valida','logs',r.pii?'fail':'ok');
   P.send('valida','limiar',lido,()=>{
    if(r.rev)P.send('limiar','rev','mid',()=>P.send('rev','sis',r.erros?'fail':'ok',()=>registra(P,r)));
    else P.send('limiar','sis',r.erros?'fail':'ok',()=>registra(P,r))})});
 const layout=()=>P.send('layout','extrai',lido,fim);
 P.send('classif','camada','ok',()=>{
  if(r.rota==='texto')P.send('camada','layout','ok',layout);
  else P.send('camada','leitor','ok',()=>P.send('leitor','layout',lido,layout))})}

const palco={
 nodes:[
  {id:'classif',label:'Classifica',x:.1,y:.16},{id:'camada',label:'Camada txt',x:.36,y:.16},{id:'layout',label:'Layout',x:.62,y:.16},{id:'extrai',label:'Extração',x:.88,y:.16},
  {id:'leitor',label:'Leitura',x:.36,y:.5},{id:'limiar',label:'Limiar',x:.62,y:.5},{id:'valida',label:'Validação',x:.88,y:.5},
  {id:'rev',label:'Revisão',x:.36,y:.84},{id:'sis',label:'Sistema',x:.62,y:.84},{id:'logs',label:'Logs',x:.88,y:.84}],
 edges:[{from:'classif',to:'camada'},{from:'camada',to:'layout',dash:true},{from:'camada',to:'leitor'},{from:'leitor',to:'layout'},
  {from:'layout',to:'extrai'},{from:'extrai',to:'valida'},{from:'valida',to:'limiar'},{from:'valida',to:'logs',dash:true},
  {from:'limiar',to:'sis'},{from:'limiar',to:'rev'},{from:'rev',to:'sis'}],
 defaults:{classifica:true,camada:true,leitor:2,layout:true,valida:true,limiar:80,mascara:true,par:8},
 controls:[
  {type:'toggle',key:'classifica',label:'Classifica o tipo antes',onTxt:'sim (schema por tipo)',offTxt:'não (tudo é fatura)'},
  {type:'toggle',key:'camada',label:'Usa a camada de texto do PDF',onTxt:'sim (PDF digital não vai ao leitor)',offTxt:'não (rasteriza tudo)'},
  {type:'range',key:'leitor',label:'Leitor das imagens',min:0,max:2,step:1,fmt:v=>LEITOR[v]},
  {type:'toggle',key:'layout',label:'Análise de layout',onTxt:'tabelas, colunas, rodapé',offTxt:'texto linha a linha'},
  {type:'toggle',key:'valida',label:'Validação cruzada',onTxt:'DV de CNPJ/CPF, soma, data',offTxt:'desligada'},
  {type:'range',key:'limiar',label:'Limiar de confiança por campo',min:0,max:100,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'mascara',label:'Mascara CPF nos logs',onTxt:'sim (***.***.***-09)',offTxt:'não (texto bruto)'},
  {type:'range',key:'par',label:'Workers em paralelo',min:1,max:16,step:1}],
 presets:[
  {label:'Produção',cfg:{}},
  {label:'Tudo para a visão',cfg:{leitor:1,camada:false}},
  {label:'OCR linha a linha',cfg:{leitor:0,layout:false}},
  {label:'Sem classificar',cfg:{classifica:false}},
  {label:'Confia na confiança',cfg:{leitor:1,valida:false,limiar:50}},
  {label:'Limiar 100%',cfg:{limiar:100}},
  {label:'CPF no log',cfg:{mascara:false}}],
 counters:[
  {key:'cobC',label:'Cobertura automática',get:P=>{const m=metricas(P.s.hist.slice(-10));return m.cob==null?'—':pc(m.cob)},dep:['docs']},
  {key:'erros',label:'Campos errados gravados',tone:'fail'},
  {key:'rev',label:'Docs na revisão',tone:'mid'},
  {key:'tC',label:'Lote de 1.000',get:P=>min(lote(P.cfg).tempo)+' min',dep:['docs']},
  {key:'uC',label:'UC por 1.000',get:P=>n0(lote(P.cfg).custo),dep:['docs']},
  {key:'pii',label:'CPF em log',tone:'fail'}],
 windows:[{key:'docs',label:'Documentos (mais recente à direita)',size:10}],
 legend:[['ok','todos os campos gravados certos sem humano'],['mid','algum campo segurado para revisão humana'],['fail','campo errado gravado no sistema ou CPF em log'],['mute','etapa desligada']],
 configNome:'pipeline de extração (simulação)',
 init(P){return {n:0,i:0,hist:[],last:null,atual:null}},
 tick(P,dt){P.every('d',CYC,()=>documento(P))},
 paint(P){const c=P.cfg,L=lote(c),a=P.s.atual,h=P.s.hist.slice(-10),m=metricas(h);
  P.node('classif',{st:c.classifica?'on':'mid',sub:a?a.id+(c.classifica?' '+a.d.tipo:'→fatura'):(c.classifica?'por tipo':'tudo fatura')});
  P.node('camada',{st:c.camada?'on':'off',sub:!c.camada?'não checa':a?(a.d.origem==='dig'?'tem texto':'sem texto'):'checa texto'});
  P.node('leitor',{st:a&&a.rota==='texto'?'idle':(c.leitor===1&&!c.camada)?'mid':'on',sub:a&&a.rota==='texto'?'pulado':['OCR','visão','híbrido'][c.leitor]+(L.visDocs?' '+L.visDocs+'/10':'')});
  P.node('layout',{st:c.layout?'on':'off',sub:c.layout?'tab·col·rodapé':'linha a linha'});
  P.node('extrai',{st:a&&a.campos.some(x=>!x.ok)?'mid':'on',sub:a?a.campos.map(x=>x.ok?'✓':'✗').join(' ')+(a.falta.length?' −CPF':''):(c.classifica?'schema/tipo':'schema fatura')});
  P.node('valida',{st:c.valida?'on':'off',sub:c.valida?'DV·soma·data':'desligada'});
  P.node('limiar',{st:c.limiar>=100||c.limiar<=0?'mid':'on',sub:'conf ≥ '+c.limiar+'%'});
  P.node('rev',{st:(P.c.rev||0)>0?'mid':'idle',sub:'fila '+(P.c.rev||0)});
  P.node('sis',{st:(P.c.erros||0)>0?'alert':'on',sub:(m.cob==null?'':pc(m.cob)+' · ')+(P.c.erros||0)+' err'});
  P.node('logs',{st:!c.mascara?'alert':'on',sub:c.mascara?'CPF ***':'CPF em claro'})},
 configText(c){const L=lote(c),X=[];
  X.push('pipeline:   # simulação; números ilustrativos');
  X.push('  classificar: '+(c.classifica?'true    # fatura | ficha → schema próprio':'false   # todo documento usa o schema de fatura'));
  X.push('  camada-texto: '+(c.camada?'true   # PDF com texto por página não vai ao leitor':'false  # rasteriza e lê toda página'));
  X.push('  leitor: '+['ocr','visao','hibrido   # OCR; visão só em foto'+(c.layout?'':' ou tabela/coluna')+'; confiança = concordância'][c.leitor]);
  X.push('  layout: '+(c.layout?'true         # tabelas, colunas, remove cabeçalho/rodapé repetido':'false        # texto na ordem das linhas'));
  X.push('  validacao: '+(c.valida?'[dv-cnpj, dv-cpf, soma-itens-igual-total, data-plausivel]':'[]'));
  X.push('  limiar-confianca: '+(c.limiar/100).toFixed(2)+'   # campo abaixo disso → revisão humana');
  X.push('  logs.mascarar-cpf: '+c.mascara);
  X.push('  workers: '+c.par+'   # visão: no máximo '+LIMV+' chamadas simultâneas (contrato ilustrativo)');
  X.push('# lote de 1.000 (estimativa): '+min(L.tempo)+' min · '+n0(L.custo)+' UC · '+L.rev*100+' docs para revisão · '+L.erros*100+' campos errados gravados');
  return X.join('\n')},
 leitura(P){const c=P.cfg,L=lote(c),a=P.s.last,h=P.s.hist.slice(-10),m=metricas(h),t=[];
  if(a){t.push(`<b>${a.id}</b> (${a.d.tipo}, ${ORIG[a.d.origem]}, ${a.d.lay}) → ${ROTA[a.rota]}. `+a.campos.map(x=>`${NOMEF[x.f]} ${x.ok?'certo':'<b>errado</b>'} ${x.conf}% → ${x.dest==='auto'?'gravado':x.flag==='val'?'revisão (regra)':'revisão (limiar)'}`).join('; ')+'.');
   const ruim=a.campos.find(x=>!x.ok);if(ruim)t.push('Motivo: '+ruim.mot+'.');
   if(a.falta.length)t.push('<b>CPF nem foi pedido</b>: o schema de fatura não tem esse campo.')}
  if(h.length){t.push(`<br>Últimos ${h.length} docs, por campo (precisão · recall · exatidão do leitor): `+['cnpj','data','total','cpf'].filter(f=>m.m[f].G||m.m[f].A).map(f=>`${NOMEF[f]} ${pc(m.m[f].prec)} · ${pc(m.m[f].rec)} · ${pc(m.m[f].exa)}`).join(' | ')+'.');
   if(m.maxErr!=null)t.push(`Calibração: a leitura errada mais confiante teve ${m.maxErr}%; a certa menos confiante, ${m.minOk}%. `+(m.maxErr>=m.minOk?'<b>As faixas se sobrepõem</b>: nenhum limiar separa sozinho.':'Um limiar entre as duas separa.'))}
  t.push(`<br>Lote de 1.000 (estimativa): <b>${min(L.tempo)} min</b>, <b>${n0(L.custo)} UC</b>, ${L.rev*100} para revisão. `+(L.visDocs&&c.par>LIMV?`Mais de ${LIMV} workers não acelera a parte de visão.`:''));
  return t.join(' ')}
};

/* ---------- helpers de prova ---------- */
/* últimos n documentos desde o início da prova, todos processados com a configuração atual */
const ult=(P,b,n)=>{const novos=P.s.n-((b&&b.s&&b.s.n)||0);if(novos<n)return null;const h=P.s.hist.slice(-n),k=chave(P.cfg);return h.every(r=>r.k===k)?h:null};
const semErro=h=>h.every(r=>!r.erros);
const nRev=h=>h.filter(r=>r.rev).length;

/* ---------- código mostrado nos passos (conferido com JDK 21) ---------- */
const DV_JAVA=`// Dígito verificador de CNPJ e CPF (módulo 11). Conferido com java Dv.java (JDK 21).
static boolean cnpjValido(String bruto) {
  String s = bruto.replaceAll("[./-]", "");
  if (!s.matches("[0-9A-Z]{12}[0-9]{2}") || s.chars().distinct().count() == 1) return false;
  int[] p1 = {5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2};
  int[] p2 = {6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2};
  return dv(s, p1) == s.charAt(12) - '0' && dv(s, p2) == s.charAt(13) - '0';
}
static boolean cpfValido(String bruto) {
  String s = bruto.replaceAll("[.-]", "");
  if (!s.matches("[0-9]{11}") || s.chars().distinct().count() == 1) return false;
  int[] p1 = {10, 9, 8, 7, 6, 5, 4, 3, 2};
  int[] p2 = {11, 10, 9, 8, 7, 6, 5, 4, 3, 2};
  return dv(s, p1) == s.charAt(9) - '0' && dv(s, p2) == s.charAt(10) - '0';
}
// soma ponderada; resto < 2 → 0, senão 11 − resto. ch − '0' vale o dígito
// (e, para letra, código ASCII − 48, como no CNPJ alfanumérico).
static int dv(String s, int[] pesos) {
  int soma = 0;
  for (int i = 0; i < pesos.length; i++) soma += (s.charAt(i) - '0') * pesos[i];
  int resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}
// cnpjValido("11.222.333/0001-81") → true   (número de exemplo)
// cnpjValido("11.222.383/0001-81") → false  (o 333 que o OCR leu como 383)
// cpfValido("123.456.789-09")      → true   (número de exemplo)`;

const CAMADA_JAVA=`// PDFBox 3.x: a página tem camada de texto aproveitável?
try (PDDocument pdf = Loader.loadPDF(new File("lote/F-101.pdf"))) {
  PDFTextStripper st = new PDFTextStripper();
  st.setSortByPosition(true);              // ordena pelo lugar na página
  for (int p = 1; p <= pdf.getNumberOfPages(); p++) {
    st.setStartPage(p);
    st.setEndPage(p);
    String txt = st.getText(pdf).strip();
    boolean temTexto = txt.length() >= 50;  // corte a calibrar no seu lote
    // temTexto → usa o texto; senão → rasteriza a página e manda ao leitor
  }
}`;

const MASK_JAVA=`// Log com CPF mascarado (mantém os 2 últimos dígitos para suporte)
static final Pattern CPF =
    Pattern.compile("\\\\b\\\\d{3}\\\\.?\\\\d{3}\\\\.?\\\\d{3}-?(\\\\d{2})\\\\b");

static String mascarar(String texto) {
  return CPF.matcher(texto).replaceAll("***.***.***-$1");
}
// "CPF 123.456.789-09" → "CPF ***.***.***-09"
// "cnpj=11.222.333/0001-81" → inalterado (não é CPF)`;

const MED_JAVA=`record Campo(String nome, boolean certo, boolean auto) {}
record Metrica(double precisao, double recall) {}

// lidos: um campo do gabarito por linha, já comparado depois de normalizar
// (data ISO, valor em BigDecimal, CNPJ só com dígitos)
static Metrica medir(List<Campo> lidos, int noGabarito) {
  long auto = lidos.stream().filter(Campo::auto).count();
  long autoCerto = lidos.stream().filter(c -> c.auto() && c.certo()).count();
  return new Metrica(auto == 0 ? Double.NaN : (double) autoCerto / auto,
                     (double) autoCerto / noGabarito);
}
// precisão = certos gravados sem humano / gravados sem humano
// recall   = certos gravados sem humano / campos que existem no gabarito`;

const SCHEMA_JSON=`{
  "tipo": "fatura",
  "campos": {
    "cnpj":  {"valor": "11222333000181", "confianca": 0.97,
              "evidencia": {"pagina": 1, "caixa": [412, 88, 640, 112]}},
    "data":  {"valor": "2026-11-03", "confianca": 0.95, "evidencia": {"pagina": 1, "caixa": [...]}},
    "total": {"valor": "1840.50", "confianca": 0.62, "evidencia": {"pagina": 2, "caixa": [...]}}
  },
  "itens": [{"descricao": "Manutenção", "valor": "1200.00"}, ...],
  "origem": {"rota": "hibrido", "leitor": "ocr+visao", "versao-pipeline": "2026.12.1"}
}`;

/* ---------- conteúdo ---------- */
const CONC=[
 ['Classificação do documento','Decidir <b>que documento é este</b> (fatura, ficha cadastral, comprovante, outro) antes de extrair.','O tipo escolhe o schema, as regras de validação e às vezes o leitor. Sem isso, uma ficha cadastral passa pelo schema de fatura e algum número dela vira “total a pagar”. Inclua a classe “outro/desconhecido” e mande para revisão: o lote real sempre traz o que ninguém previu.','A triagem do pronto-socorro: decide a fila antes do atendimento.','Primeira página → “ficha” (confiança 0,96) → schema de ficha: CNPJ, data, CPF do responsável.'],
 ['Camada de texto','PDF gerado por sistema guarda o texto (caracteres + posição). PDF escaneado guarda uma imagem por página; não há texto a extrair.','Detecte por página: extraia o texto e veja se há caracteres suficientes. Pegadinhas: PDF “pesquisável” cuja camada veio de um OCR antigo (o texto existe, a qualidade é desconhecida); fonte sem mapa Unicode (sai texto ilegível); página mista (texto + carimbo escaneado).','Ler o livro × ler a fotocópia do livro.','<code>pdftotext -layout fatura.pdf -</code> imprime o texto; vazio → página de imagem.'],
 ['OCR clássico','Motor que transforma pixels em caracteres, palavra por palavra, com posição (caixa) e confiança por palavra.','Barato, roda local (o documento não sai da sua rede), rápido e auditável. Sofre com foto inclinada, sombra, baixa resolução, letra manuscrita, e devolve texto em linhas: tabela e coluna precisam de análise de layout. A confiança por palavra costuma ser útil para triagem, mas precisa ser conferida no seu gabarito.','Digitador muito rápido que não entende o que lê.','<code>tesseract pagina.png saida -l por tsv</code> → colunas <code>left top width height conf text</code> por palavra.'],
 ['Modelo de visão','LLM que recebe a imagem da página (ou o PDF) e devolve os campos, de preferência em JSON com schema.','Entende layout, tabela, carimbo e foto torta sem regra nenhuma. Custa mais por página, é mais lento, tem limite de chamadas simultâneas e erra de outro jeito: copia um dígito errado de um número longo ou <b>preenche um campo ilegível com um valor plausível</b>. A confiança que ele “declara” não é uma probabilidade calibrada.','Contador experiente que lê qualquer nota, mas às vezes completa de cabeça o que não enxergou.','Lab <a href="../ia-multimodal/">Multimodal</a>: como a imagem entra no pedido e quanto custa.'],
 ['Híbrido','OCR em tudo; visão só onde o OCR não basta (foto, layout difícil, confiança baixa). Quando os dois leem o mesmo campo, a <b>concordância</b> vira confiança.','Paga a visão só numa fração do lote e ganha um segundo leitor independente para checar o primeiro. Custa mais código: roteamento, comparação normalizada, duas fontes de erro para monitorar.','Duas pessoas digitando o mesmo formulário; só se confere onde divergem.','OCR “11.222.333/0001-81” × visão “11.222.333/0001-31” → discordam → confiança 0,50 → revisão.'],
 ['Análise de layout','Recuperar a estrutura da página: blocos, colunas, tabelas (linhas × colunas), cabeçalho e rodapé repetidos.','Sem ela, o texto sai na ordem das linhas: duas colunas se intercalam e o “Subtotal desta página” do rodapé parece o total. Pode vir do próprio motor de OCR, de uma etapa dedicada ou de regras por fornecedor (template). Template é exato e quebra quando o fornecedor muda o modelo.','Ler um jornal linha por linha atravessando todas as colunas.','Duas colunas “Abertura 03/02/2019 · Atualização 10/11/2026”: linha a linha, a data errada fica ao lado do rótulo.'],
 ['Confiança por campo','Um número por campo extraído que deveria indicar a chance de ele estar certo.','Do OCR: agregue a confiança das palavras do campo (o mínimo é conservador). Da visão: autodeclarada, use só depois de medir. Do híbrido: concordância entre leitores. Em qualquer caso, <b>calibre no gabarito</b>: compare a faixa de confiança dos acertos com a dos erros.','Termômetro: só vale se você conferiu com um termômetro bom.','OCR: CNPJ errado com 93%; acertos com 95%. Limiar 80 deixa o erro passar.'],
 ['Validação cruzada','Regras que conferem o valor lido contra ele mesmo ou contra outro campo: dígito verificador, soma dos itens = total, data plausível, CNPJ no cadastro de fornecedores.','Pega erros que a confiança não pega (leitura errada e confiante). Só cobre o que tem redundância: uma fatura sem itens não tem soma para conferir; uma data trocada por outra data válida passa. DV válido não prova que é o CNPJ certo, só que é um CNPJ possível.','Prova dos nove: pega muito erro de conta, não todos.','DV do CNPJ pega o 333 lido como 383; não pega a data da coluna vizinha.'],
 ['Métricas por campo','Comparar a extração com um gabarito rotulado por pessoas, campo a campo.','<b>Exatidão do leitor</b>: campos lidos iguais ao gabarito (após normalizar) / campos do gabarito; mede o leitor. <b>Precisão</b>: dos gravados sem humano, quantos certos. <b>Recall</b> (cobertura automática): dos campos do gabarito, quantos foram gravados certos sem humano. O limiar troca precisão por recall; a exatidão não muda com ele.','Prova corrigida questão por questão, não só a nota final.','CNPJ: precisão 100%, recall 90%; Total: precisão 100%, recall 75%.']];

const CONFUSOES=[
 ['PDF é texto','PDF é um contêiner: pode ter texto, imagem ou os dois. Verifique por página.'],
 ['OCR resolve PDF escaneado','Resolve os caracteres. Tabela, coluna e rodapé ainda pedem análise de layout.'],
 ['Modelo de visão substitui o OCR em tudo','Entende layout, mas custa mais, é mais lento, tem limite de concorrência e erra de outro jeito (preenche o ilegível). Em lote, costuma ficar na fração difícil.'],
 ['Confiança 90% = 90% de chance de estar certo','Só se estiver calibrada. Confiança autodeclarada de modelo costuma ficar alta nos acertos e nos erros.'],
 ['JSON válido no schema = dado certo','O schema garante formato. Um CNPJ com um dígito trocado é uma string válida.'],
 ['DV válido = CNPJ certo','DV pega quase todo erro de um dígito e quase toda troca de vizinhos. Um CNPJ válido de outra empresa passa: confira com o cadastro.'],
 ['Subir o limiar sempre aumenta a qualidade','Aumenta a precisão até onde a confiança separa; depois só manda acertos para revisão: recall e custo pioram.'],
 ['Mais workers, lote mais rápido','Só até o gargalo. Se a visão aceita N chamadas simultâneas, o resto espera.']];

Object.assign(window.TEMA={},{
id:'ia-extracao-ocr',titulo:'Extração de documentos e OCR',curto:'Extração e OCR',alvo:4,
premissa:'Nível assumido: dev que já fez os labs “Multimodal” (como imagem e PDF entram no pedido) e “Saída estruturada” (JSON Schema, validação, retry). Aqui o recorte é o pipeline de extração em produção, em lote: classificar, detectar camada de texto, escolher o leitor (OCR, visão ou híbrido), layout, schema com confiança por campo, validação cruzada, revisão por limiar, métricas por campo, custo, vazão e dados pessoais. O lote (faturas e fichas cadastrais de fornecedores), CNPJs, CPFs, confianças, custos (UC = unidade de custo fictícia), tempos e o limite de chamadas simultâneas são FICTÍCIOS e ILUSTRATIVOS. Os números de CNPJ e CPF usados são exemplos clássicos de documentação, com dígito verificador conferido em script.',
palco,
inicio:{titulo:'Ler o documento é a parte fácil. Saber quando a leitura está errada é o produto.',
 lead:'Contas a pagar de uma distribuidora fictícia recebe mil documentos por dia: faturas em PDF gerado por sistema, faturas escaneadas, fotos de celular e, misturadas, fichas cadastrais de fornecedores. O pipeline precisa decidir <b>que documento é</b>, <b>se precisa ler pixels</b>, <b>com que leitor</b>, <b>como a página está organizada</b>, extrair cada campo com uma confiança, <b>conferir</b> o que der para conferir e mandar para uma pessoa só o que não der. E medir tudo isso campo a campo, com custo e prazo.',
 pontos:[['Rotear antes de ler','Classificar o tipo escolhe o schema. Checar a camada de texto evita mandar ao leitor o que já é texto: é o atalho mais barato e mais exato do pipeline.'],
  ['Escolher o leitor','OCR clássico é barato, local e rápido, mas lê em linhas. Visão entende layout e foto, custa mais, é lenta e preenche o ilegível. Híbrido usa OCR em tudo e visão só onde precisa, com concordância como confiança.'],
  ['Desconfiar com método','Confiança por campo, calibrada num gabarito. Validação cruzada (dígito verificador, soma, data). Limiar que manda à revisão humana só o duvidoso.'],
  ['Medir por campo, em lote','Precisão, recall e exatidão por campo, não uma “acurácia” média. Custo por mil incluindo gente, tempo do lote com o gargalo real e CPF fora dos logs.']]},
labIntro:'Cada token é um documento do lote fictício (10 documentos em ciclo). Ligue e desligue classificação, camada de texto, layout e validação; troque o leitor; mova o limiar; mascare os logs; mude os workers. Acompanhe a cobertura automática, os campos errados gravados, a fila de revisão, o tempo e o custo estimados para 1.000 documentos. Números ilustrativos.',

context:[
 {titulo:'Tudo para o modelo de visão',cfg:{leitor:1,camada:false},texto:'Primeira versão: toda página vira imagem e vai para um modelo de visão, até os PDFs gerados por sistema. A qualidade é boa, mas o lote de 1.000 leva mais de uma hora e o contrato só permite 2 chamadas de visão simultâneas (ilustrativo).',olhe:'“Lote de 1.000” acima de 60 min e o custo por mil.',foco:['camada','leitor']},
 {titulo:'Troca para OCR, linha a linha',cfg:{leitor:0,layout:false},texto:'Para baratear, o time troca para OCR clássico e usa o texto na ordem das linhas. Fica rápido. Mas a ficha em duas colunas devolve a data da coluna vizinha com confiança alta, e o subtotal do rodapé passa por total.',olhe:'“Campos errados gravados” subindo, apesar da validação ligada.',foco:['leitor','layout','sis']},
 {titulo:'Ficha cadastral virou conta a pagar',cfg:{classifica:false},texto:'Fichas cadastrais chegam no mesmo lote das faturas. Sem classificar, o schema de fatura pede “total” e o capital social vira valor a pagar; o CPF do responsável nem é pedido.',olhe:'Extração com “−CPF” e erros gravados nas fichas C-201 e C-202.',foco:['classif','extrai','sis']},
 {titulo:'Confiar na confiança',cfg:{leitor:1,valida:false,limiar:50},texto:'Sem validação, alguém propõe: “é só gravar o que vier com confiança alta”. O modelo de visão declara 90% para tudo, inclusive para o CNPJ com dígito trocado e para o total borrado que ele preencheu.',olhe:'Na leitura do Lab, a faixa de confiança dos erros encosta na dos acertos.',foco:['limiar','valida']},
 {titulo:'Produção: rota, híbrido, regra e limiar',cfg:{},texto:'PDF digital sai pela camada de texto; escaneado vai ao OCR com análise de layout; foto vai à visão e é conferida contra o OCR. Dígito verificador e soma pegam o que a confiança não pega; o limiar segura o resto. Dois documentos em dez vão para revisão; nenhum campo errado entra.',olhe:'Cobertura ~93%, zero erros, lote em ~16 min.',foco:['camada','leitor','valida','limiar']},
 {titulo:'O CPF que foi parar no log',cfg:{mascara:false},texto:'Para depurar a extração, alguém loga o texto bruto do documento. As fichas cadastrais têm CPF do responsável: agora ele está em todo log, em toda ferramenta de busca de log e em todo backup.',olhe:'“CPF em log” subindo e o nó Logs em vermelho.',foco:['logs']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O caminho de um documento (PDF, digitalização, foto) até campos confiáveis num sistema, em escala: roteamento, leitura, layout, extração, validação, revisão humana, medição, custo e privacidade.</p>'],
  ['Pré-requisitos e vizinhos','<p><b>Antes:</b> <a href="../ia-multimodal/">Multimodal</a> (blocos de imagem e documento, custo por pixel, PDF como texto + páginas) e <a href="../saida-estruturada/">Saída estruturada</a> (schema, validação no domínio, retry). <b>Ao lado:</b> <a href="../ia-chunking-avancado/">Chunking avançado</a> (o que fazer com o texto extraído para RAG), <a href="../evals/">Evals</a> (conjunto de avaliação com mais rigor) e <a href="../guardrails/">Guardrails</a> (dados pessoais).</p>'],
  ['O que este lab não ensina','<p>Como funciona um motor de OCR por dentro, treino de modelos de layout, como montar o pedido de imagem (lab Multimodal), chunking para RAG, preços de provedores.</p>'],
  ['Propriedade a preservar','<p><b>Nenhum campo errado é gravado sem uma pessoa ter visto; o lote cabe no prazo e no custo; nenhum CPF fica em claro nos logs.</b></p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto, conceitos e a decisão de leitor.</li><li>Passos: rotear e ler (camada, OCR, visão, híbrido, layout).</li><li>Passos: schema, confiança, validação, limiar. Cenários.</li><li>Medir, custo, PII; tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não ler pixels: camada de texto, XML ou API da origem','O dado já existe como texto: PDF gerado por sistema, documento fiscal com XML, portal com API.','Página escaneada, foto, PDF cuja camada veio de um OCR ruim ou de fonte sem mapa Unicode.','Quase grátis e exato nos caracteres × ainda precisa de layout para tabela e coluna.'],
   ['OCR clássico + análise de layout','Volume alto, escaneado razoável, documento não pode sair da sua rede, precisa de posição de cada palavra.','Foto de celular, manuscrito, layouts muito variados sem regra que os cubra.','Barato, rápido, auditável, confiança por palavra × lê em linhas e erra caractere em imagem ruim.'],
   ['Modelo de visão em tudo','Volume baixo, formatos muito variados, prova de conceito, perguntas sobre o visual.','Lote grande com prazo; PDF digital; dado que não pode ir a um provedor externo.','Entende layout sem regra × custo e latência por página, limite de concorrência, preenche o ilegível com confiança alta.'],
   ['Híbrido: OCR em tudo, visão na fração difícil','Lote misto com prazo e custo; quer um segundo leitor para conferir o primeiro.','Lote pequeno e homogêneo, em que um leitor só já atinge a meta.','Custo e tempo perto do OCR, qualidade perto da visão × roteamento, comparação e dois leitores para operar.'],
   ['Template por fornecedor (regras de posição)','Poucos fornecedores, modelo fixo, volume alto de cada um.','Muitos fornecedores ou modelos que mudam sem aviso.','Exato e barato × quebra em silêncio quando o modelo muda; precisa de alerta por queda de métrica.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Erro confiante','<p><b>Como acontece.</b> OCR lê 333 como 383 com 93% de confiança; a visão preenche um total borrado com um valor plausível e 90%; o texto linha a linha pega a data da coluna vizinha com 99%. <b>Impacto.</b> Pagamento para o CNPJ errado, valor errado, cadastro errado. <b>Detecção.</b> Validação cruzada (DV, soma, cadastro), concordância entre leitores, amostra revisada. <b>Recuperação.</b> Reprocessar com a versão corrigida do pipeline: guarde o original e a versão que extraiu cada campo.</p>'],
   ['Limiar mal calibrado','<p>Baixo demais: o erro passa. Alto demais: tudo vai para gente, a fila não fecha e o custo explode (revisão humana é o item mais caro da conta). Calibre por campo, num gabarito com documentos reais de cada origem, e reveja quando mudar leitor, modelo ou fornecedor.</p>'],
   ['Gargalo de vazão','<p>Visão tem latência alta e limite de chamadas simultâneas. Subir workers não passa do limite. Mitigação: tirar da visão o que não precisa dela (camada de texto, OCR com layout), fila com retry e backoff para os limites, lote noturno quando o prazo permitir.</p>'],
   ['Dado pessoal em todo lugar','<p>Fichas têm CPF, nome, endereço. O texto bruto vai para logs, traces, filas de erro, prompts salvos para depuração, ferramenta de revisão. Minimize: extraia só os campos necessários, mascare em logs, defina retenção, controle quem vê a fila de revisão e o que o contrato do provedor permite fazer com o documento (LGPD).</p>'],
   ['Deriva silenciosa','<p>Um fornecedor troca o modelo da fatura, o scanner da filial muda a resolução, o provedor atualiza o modelo. Nada quebra: a precisão cai. Monitore taxa de revisão e motivo por origem e por campo, e reavalie o gabarito periodicamente.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, escolha a abordagem e justifique.',itens:[
   ['Notas de um único fornecedor grande, 30 mil por mês, PDF gerado pelo sistema dele','Camada de texto + regras/template, com alerta de queda de métrica','O texto já existe e o modelo é fixo; leitor de pixels só adicionaria custo e erro.'],
   ['Faturas de 800 fornecedores, metade escaneada, prazo de D+1','Híbrido: camada de texto, OCR com layout, visão na fração difícil, validação e limiar','Lote grande e variado com prazo: a visão fica onde rende e a validação segura os erros dos dois leitores.'],
   ['Prova de conceito com 200 documentos variados para decidir se vale automatizar','Modelo de visão em tudo, com gabarito e métricas por campo','Volume baixo: custo e prazo não importam; o objetivo é medir rápido o teto de qualidade.'],
   ['Prontuários escaneados que não podem sair da rede da empresa','OCR local + layout (sem visão externa, ou visão hospedada internamente)','A restrição de dado decide antes da qualidade.'],
   ['Comprovantes fotografados pelo celular, campo “valor” decide um reembolso','Visão (ou híbrido) + validação + revisão por limiar','Foto derruba o OCR; erro custa dinheiro, então o duvidoso vai para uma pessoa.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:CONFUSOES},
 {tipo:'html',titulo:'As três métricas, num exemplo',html:'<p>Gabarito: 10 documentos, 10 CNPJs. O leitor acertou 9 (exatidão 90%). O limiar mandou 2 para revisão: um errado e um certo. Gravados sem humano: 8, todos certos.</p><ul><li><b>Exatidão do leitor</b> = 9 / 10 = 90% (não depende do limiar).</li><li><b>Precisão</b> = 8 / 8 = 100% (dos gravados sem humano, quantos certos).</li><li><b>Recall / cobertura automática</b> = 8 / 10 = 80% (do que existe, quanto entrou certo sem humano).</li></ul><p class="muted">Compare só depois de normalizar: “03/11/2026” e “2026-11-03” são a mesma data; “1.840,50” e “1840.50” o mesmo valor. Separe por campo e por origem (digital, escaneado, foto): a média esconde a família que falha.</p>'}],

passosCfg:{},
passos:[
 {titulo:'Rotear antes de ler',intro:'As duas decisões mais baratas do pipeline: que documento é e se precisa ler pixels.',passos:[
  {t:'Classificar o tipo',d:'Uma etapa leve (regras na primeira página, um classificador ou um modelo pequeno) decide fatura × ficha × outro. O tipo escolhe o schema e as regras. “Outro” vai para revisão, não para o schema mais parecido.',cfg:{},foco:['classif'],caminho:['classif','camada']},
  {t:'Sem classificar',d:'A ficha cadastral passa pelo schema de fatura: o capital social vira total a pagar, com confiança alta. Nenhuma regra pega, porque o documento inteiro é de outro tipo.',cfg:{classifica:false},foco:['classif','extrai','sis'],tipo:'fail'},
  {t:'Detectar a camada de texto, por página',d:'PDF gerado por sistema traz o texto. Extraia por página e decida: com texto, pula o leitor; sem texto, rasteriza e lê. Exemplo com PDFBox 3.x; o corte de 50 caracteres é um ponto de partida a calibrar.',code:CAMADA_JAVA,cfg:{},foco:['camada','layout'],caminho:['classif','camada','layout']},
  {t:'Pela linha de comando',d:'Para inspecionar um caso: <code>pdftotext</code> (Poppler) imprime o texto; <code>-layout</code> tenta manter a posição física, útil para ver colunas e tabelas.',code:'pdftotext -layout lote/F-101.pdf -     # "-" = saída no terminal\npdftotext -layout lote/F-103.pdf -     # escaneado: sai vazio',foco:['camada']},
  {t:'Sem checar a camada',d:'Tudo é rasterizado e lido de novo, inclusive o que já era texto exato. Com visão, o lote fica lento e caro; com OCR, você troca caracteres exatos por caracteres prováveis.',cfg:{leitor:1,camada:false},foco:['camada','leitor'],tipo:'mid'}]},
 {titulo:'Ler: OCR, visão ou híbrido',intro:'Três leitores, três jeitos de errar. Números ilustrativos.',passos:[
  {t:'OCR clássico',d:'Tesseract é um motor de OCR de código aberto; a saída TSV traz, por palavra, a caixa e a confiança (0 a 100; -1 nas linhas que não são palavra). <code>-l por</code> exige o pacote de idioma português instalado.',code:'tesseract pagina.png saida -l por tsv\n# saida.tsv: level page_num block_num par_num line_num word_num\n#            left top width height conf text',cfg:{leitor:0},foco:['leitor'],caminho:['camada','leitor','layout']},
  {t:'OCR em foto',d:'Foto inclinada e com sombra: o OCR troca caracteres e a confiança cai. Aqui a confiança <b>funciona</b>: os erros ficam abaixo de 55%, e o limiar os segura.',cfg:{leitor:0},foco:['leitor','limiar'],tipo:'mid'},
  {t:'Modelo de visão',d:'Lê a página como uma pessoa: tabela, coluna e foto torta sem regra. Custa mais, demora mais e só aceita poucas chamadas simultâneas (ilustrativo: 2). E a confiança autodeclarada fica em 90% nos acertos e nos erros.',cfg:{leitor:1},foco:['leitor'],caminho:['camada','leitor','layout']},
  {t:'Híbrido',d:'OCR em tudo; a visão entra só em foto (e em tabela/coluna quando não há análise de layout). Os dois leem o mesmo campo: concordam → confiança alta; discordam → baixa. Um leitor confere o outro.',cfg:{},foco:['leitor'],caminho:['camada','leitor','layout','extrai']},
  {t:'Análise de layout',d:'Sem ela, duas colunas se intercalam e o rodapé “Subtotal desta página” vira o total, com confiança alta: os caracteres estão certos, a <b>estrutura</b> é que está errada. Vale também para a camada de texto.',cfg:{leitor:0,layout:false},foco:['layout'],tipo:'fail'},
  {t:'Com layout',d:'Tabela reconhecida como linhas × colunas, colunas lidas em ordem, cabeçalho e rodapé repetidos removidos. Com isso o OCR resolve tabelas e colunas, e o híbrido manda menos páginas para a visão.',cfg:{leitor:0},foco:['layout','leitor'],caminho:['leitor','layout','extrai']}]},
 {titulo:'Extrair para um schema, com confiança por campo',intro:'O formato do resultado decide o que dá para validar, revisar e auditar depois.',passos:[
  {t:'Um valor, uma confiança e uma evidência por campo',d:'Guarde valor normalizado, confiança, página e caixa de onde veio, e a rota/versão do pipeline. A revisão humana abre direto na região; o reprocessamento sabe o que refazer. (Formato ilustrativo, não é API de nenhum produto.)',code:SCHEMA_JSON,foco:['extrai']},
  {t:'Confiança de cada leitor',d:'<b>Camada de texto</b>: os caracteres são exatos; o risco é estrutura. <b>OCR</b>: agregue a confiança das palavras do campo (o mínimo é conservador). <b>Visão</b>: autodeclarada, não calibrada. <b>Híbrido</b>: concordância após normalizar. Em todos, calibre no gabarito.',foco:['extrai','limiar']},
  {t:'Normalizar antes de comparar',d:'Data para ISO, valor para <code>BigDecimal</code> (vírgula decimal, ponto de milhar), CNPJ/CPF só com dígitos (ou letras, no CNPJ alfanumérico). Sem isso, a concordância e as métricas medem formatação, não leitura.',foco:['extrai']},
  {t:'Schema não basta',d:'O lab Saída estruturada garante JSON no formato. Um CNPJ com um dígito trocado continua sendo uma string de 14 caracteres válida.',cfg:{valida:false},foco:['extrai','sis'],tipo:'mid'}]},
 {titulo:'Conferir e decidir: validação, limiar e revisão',intro:'Regra pega o erro confiante; limiar pega o erro duvidoso; a pessoa vê o resto.',passos:[
  {t:'Dígito verificador',d:'CNPJ e CPF têm dois dígitos verificadores (módulo 11). Pega quase todo erro de um dígito e quase toda troca de vizinhos; num teste por força bruta, escaparam cerca de 2 em mil erros de um dígito no CPF e menos ainda no CNPJ. E um CNPJ válido de outra empresa também passa: confira com o cadastro de fornecedores.',code:DV_JAVA,cfg:{},foco:['valida'],caminho:['extrai','valida','limiar','rev']},
  {t:'Soma e datas',d:'Soma dos itens = total (só existe quando o documento tem itens). Data que não existe (31/13) ou fora da janela plausível. Uma data válida da coluna vizinha passa: regra cobre o que tem redundância.',foco:['valida']},
  {t:'Sem validação',d:'O CNPJ do F-107 (OCR leu 383 no lugar de 333, 93%) passa pelo limiar de 80% e é gravado.',cfg:{valida:false},foco:['valida','sis'],tipo:'fail'},
  {t:'Limiar por campo',d:'Campo abaixo do limiar vai para revisão; o resto do documento pode seguir. Na revisão, a pessoa vê a imagem da região, o valor lido e o motivo (regra ou confiança). A correção dela vira rótulo para o gabarito.',cfg:{},foco:['limiar','rev'],caminho:['valida','limiar','rev','sis']},
  {t:'Limiar alto demais',d:'Com 100%, nada passa: cobertura zero e o custo por mil quadruplica (a revisão humana é o item mais caro, ilustrativo).',cfg:{limiar:100},foco:['limiar','rev'],tipo:'mid'}]},
 {titulo:'Medir, custear e proteger',intro:'O que muda a conversa com o negócio: números por campo, custo por mil e onde está o CPF.',passos:[
  {t:'Métricas por campo',d:'Rotule um gabarito com documentos reais de cada origem. Por campo: exatidão do leitor, precisão e recall do que foi gravado sem humano. Escolha o limiar pela precisão exigida e veja quanto recall sobra.',code:MED_JAVA,foco:['sis','limiar']},
  {t:'Custo por mil, com gente',d:'Some leitura (camada, OCR, visão), análise de layout e <b>revisão humana</b>. No palco, a revisão domina a conta: reduzir revisão desnecessária vale mais que trocar de leitor. Números ilustrativos (UC).',cfg:{},foco:['rev','sis']},
  {t:'Vazão e gargalo',d:'Tempo do lote ≈ trabalho local / workers + trabalho de visão / min(workers, limite de chamadas). Com tudo na visão, 16 workers rendem o mesmo que 2.',cfg:{leitor:1,camada:false,par:16},foco:['leitor'],tipo:'mid'},
  {t:'CPF fora dos logs',d:'Logue ids, rota, confianças e motivos; não o texto bruto. Se precisar do texto, mascare. Revise também traces, filas de erro, prompts salvos e a ferramenta de revisão.',code:MASK_JAVA,cfg:{},foco:['logs'],caminho:['valida','logs']},
  {t:'Texto bruto no log',d:'Cada ficha processada deixa um CPF em claro no log.',cfg:{mascara:false},foco:['logs'],tipo:'fail'}]}],

cenarios:[
 Q('Tudo vai para o modelo de visão, 8 workers, lote de 1.000 em ~67 min. Subir para 16 workers deixa o lote perto de 34 min?',['Sim, dobra a vazão','Não: a visão aceita só 2 chamadas simultâneas (ilustrativo); o tempo quase não muda','Piora, por contenção'],1,'O gargalo é o limite de concorrência da visão. O que reduz o tempo é tirar documentos da visão: camada de texto e OCR para o que não precisa dela.',{titulo:'Workers não passam do gargalo',situacao:'Lote noturno com prazo de 30 min.',skill:'camada',antes:{leitor:1,camada:false},setup:{leitor:1,camada:false,par:16},rotulo:'16 workers, tudo na visão',ate:P=>P.s.n>=2,tempo:8,resultado:P=>`Lote de 1.000: ${min(lote(P.cfg).tempo)} min com ${P.cfg.par} workers.`,erros:['Escalar workers sem olhar o limite do provedor.','Mandar PDF digital para a visão.']}),
 Q('OCR, texto linha a linha, validação ligada. Que erro chega ao sistema?',['Nenhum: a validação pega tudo','A data da coluna vizinha (C-201, F-106); os totais trocados pelo subtotal vão para revisão pela soma','Só erros de foto'],1,'A soma pega o subtotal do rodapé nas faturas com itens. Uma data válida da coluna vizinha não tem regra que a pegue, e veio com confiança alta.',{titulo:'Linha a linha',situacao:'Ficha em duas colunas e faturas com tabela.',skill:'layout',setup:{leitor:0,layout:false},rotulo:'OCR sem layout',ate:P=>(P.c.erros||0)>=1,tempo:12,resultado:P=>{const L=lote(P.cfg);return `No ciclo de 10: ${L.erros} campos errados gravados e ${L.rev} documentos na revisão.`},erros:['Achar que caractere certo é campo certo.','Confiar na confiança alta de um erro de estrutura.']}),
 Q('Sem classificar, a ficha cadastral C-201 passa pelo schema de fatura. O que acontece?',['O schema rejeita a ficha','O capital social é gravado como total a pagar e o CPF do responsável se perde','Vai para revisão pela soma'],1,'O documento inteiro é de outro tipo: não há itens para a soma conferir, e o CPF não está no schema.',{titulo:'Ficha como fatura',situacao:'Lote misto de contas a pagar e cadastro.',skill:'classifica',setup:{classifica:false},rotulo:'sem classificar',ate:P=>(P.c.erros||0)>=1,tempo:12,resultado:P=>{const L=lote(P.cfg);return `No ciclo de 10: ${L.erros} totais espúrios gravados; ${L.falta} CPFs não extraídos.`},erros:['Tratar “outro tipo” como “fatura estranha”.']}),
 Q('Visão sem validação, limiar 90%. Subir o limiar para 95% resolve os erros?',['Sim, sem efeito colateral','Resolve os erros, mas manda todo documento lido pela visão para revisão','Não muda nada'],1,'A confiança autodeclarada é 90% nos acertos e nos erros: não separa. Acima dela, tudo vai para gente.',{titulo:'Confiança que não separa',situacao:'Proposta: gravar o que vier com confiança alta.',skill:'limiar',antes:{leitor:1,valida:false,limiar:90},setup:{leitor:1,valida:false,limiar:95},rotulo:'limiar 95',ate:P=>(P.c.rev||0)>=3,tempo:12,resultado:P=>{const L=lote(P.cfg);return `No ciclo de 10: ${L.rev} na revisão; cobertura automática ${pc(L.m.cob)}.`},erros:['Ler confiança de modelo como probabilidade calibrada.']}),
 Q('Híbrido, limiar 80, validação desligada. O OCR leu o CNPJ do F-107 com 93%. O que acontece?',['Vai para revisão pelo limiar','É gravado com um dígito errado','O híbrido chama a visão e corrige'],1,'93% passa pelo limiar de 80, e o F-107 é escaneado simples: o híbrido não chama a visão. Só o dígito verificador pegaria.',{titulo:'Erro confiante do OCR',situacao:'Validação desligada “porque atrasa”.',skill:'validacao',setup:{valida:false},rotulo:'sem DV',ate:P=>(P.c.erros||0)>=1,tempo:14,resultado:P=>`No ciclo de 10 documentos: ${lote(P.cfg).erros} campo(s) errado(s) gravado(s), ${lote(P.cfg).rev} na revisão.`,erros:['Achar que confiança alta = certo.','Desligar a regra mais barata do pipeline.']}),
 Q('Limiar em 100%. O que acontece com qualidade, cobertura e custo?',['Qualidade perfeita e custo igual','Zero erro, cobertura zero e custo por mil ~4× maior','O pipeline para'],1,'Nada passa sem gente. A revisão humana é o item mais caro (ilustrativo); a fila não fecha no prazo.',{titulo:'Revisão de tudo',situacao:'Depois de um incidente, alguém pede “revisa tudo”.',skill:'medir',antes:{},setup:{limiar:100},rotulo:'limiar 100',ate:P=>(P.c.rev||0)>=3,tempo:10,resultado:P=>{const L=lote(P.cfg);return `Cobertura ${pc(L.m.cob)}; ${n0(L.custo)} UC por mil.`},erros:['Medir só precisão.','Esquecer o custo de gente.']}),
 Q('Log com o texto bruto do documento. O que vaza?',['Nada: só faturas','O CPF do responsável de cada ficha cadastral, em claro','Só o CNPJ, que é público'],1,'Ficha tem CPF; o texto bruto o leva para o log e para todo lugar que lê o log.',{titulo:'Texto bruto no log',situacao:'Depuração de extração em produção.',skill:'medir',setup:{mascara:false},rotulo:'CPF no log',ate:P=>(P.c.pii||0)>=1,tempo:12,resultado:P=>`${P.c.pii||0} CPF(s) em claro no log.`,erros:['Logar payload inteiro “só por enquanto”.']})],

skills:[
 {id:'classifica',nome:'Classificar o tipo antes de extrair',curto:'Classificação',
  main:Q('Fichas cadastrais chegam no lote de faturas e o pipeline usa só o schema de fatura. O que vai para o sistema?',['Nada: o schema rejeita','O capital social como total a pagar, e sem o CPF','Só a ficha, inteira'],1,'Schema de fatura em ficha extrai o número mais parecido com total.',{setup:{classifica:false},rotulo:'sem classificar',ate:P=>(P.c.erros||0)>=1,tempo:14,resultado:P=>`No ciclo de 10 documentos: ${lote(P.cfg).erros} campo(s) errado(s) gravado(s), ${lote(P.cfg).rev} na revisão.`}),
  nar:Q('O que a classificação decide no pipeline?',['Só o nome da pasta','O schema, as regras de validação e às vezes o leitor','A resolução da imagem'],1,'Tipo → schema → regras.'),
  devil:Q('Então basta treinar com fatura e ficha, e o classificador resolve, certo?',['Certo','Não: precisa de uma classe “outro/desconhecido” que vai para revisão, e de métrica da própria classificação','Sim, se a confiança for alta'],1,'O lote real traz o que ninguém previu; forçar o tipo mais parecido repete o erro da ficha.'),
  explica:'Classificar é a primeira decisão: que documento é. Ela escolhe o schema, as regras (soma de itens só existe em fatura; CPF só em ficha) e pode mudar o leitor. Inclua “outro”, mande para revisão e meça a classificação no gabarito como qualquer campo. Errar o tipo produz erros com confiança alta, que nenhuma regra do tipo errado pega.',
  reteste:Q('Chega um contrato de prestação de serviço no lote de faturas. Melhor destino?',['Schema de fatura, que é o mais parecido','Classe “outro” → revisão','Descartar'],1,'Forçar o schema mais parecido gera campos espúrios.'),
  tarefa:{texto:'Fichas cadastrais e faturas chegam misturadas. Faça <b>10 documentos seguidos</b> sem <b>nenhum campo errado gravado</b> e com o <b>CPF do responsável extraído</b> de toda ficha.',setup:{classifica:false},
   check:(P,b)=>{const h=ult(P,b,10);return !!h&&semErro(h)&&h.every(r=>!r.falta.length)},dica:'O problema não é a leitura: os caracteres estão certos. É a pergunta feita ao documento.',ok:'Cada tipo com o seu schema: a ficha deixa de virar conta a pagar e o CPF passa a ser pedido.'}},
 {id:'camada',nome:'PDF digital × escaneado: usar a camada de texto',curto:'Camada de texto',
  main:Q('Todo PDF é rasterizado e lido pelo modelo de visão, inclusive os gerados por sistema. Qual o desperdício?',['Nenhum, a visão lê melhor','Pagar e esperar a visão para ler o que já é texto exato','Só espaço em disco'],1,'PDF digital tem os caracteres exatos; rasterizar troca exato por provável e caro.',{setup:{leitor:1,camada:false},rotulo:'tudo na visão',ate:P=>P.s.n>=2,tempo:8,resultado:P=>`Lote de 1.000: ${min(lote(P.cfg).tempo)} min.`}),
  nar:Q('Como saber se uma página de PDF é escaneada?',['Pelo tamanho do arquivo','Extraindo o texto da página: vazio ou quase vazio → imagem','Pela extensão'],1,'Teste por página; PDFs mistos existem.'),
  devil:Q('Então: tem texto → confia no texto, sempre?',['Sempre','Não: a camada pode vir de um OCR antigo ruim ou de fonte sem mapa Unicode; confira a qualidade (caracteres válidos, palavras conhecidas)','Só se o PDF for recente'],1,'Ter texto não prova que o texto é bom.'),
  explica:'Detecte a camada de texto por página (PDFBox, <code>pdftotext</code>). Com texto bom, pule o leitor: é o caminho mais barato e exato, e ainda precisa de layout. Sem texto, rasterize e leia. Cuidado com camada de OCR antigo, fonte sem mapa Unicode e páginas mistas. Em lote, isso também tira carga do gargalo de visão.',
  reteste:Q('Lote com 30% de PDFs digitais, tudo vai à visão, limite de 2 chamadas. Primeira otimização?',['Mais workers','Usar a camada de texto dos digitais','Comprimir as imagens'],1,'Workers não passam do limite; tirar trabalho da visão passa.'),
  tarefa:{texto:'O time decidiu manter o <b>modelo de visão</b> como leitor. Faça o lote de 1.000 caber em <b>50 min</b>, com <b>10 documentos seguidos</b> sem campo errado gravado.',setup:{leitor:1,camada:false},restricao:c=>c.leitor===1,
   check:(P,b)=>{const h=ult(P,b,10);return !!h&&semErro(h)&&lote(P.cfg).tempo<=50*60},dica:'Mais workers não passam do limite de chamadas da visão. Quais documentos não precisam dela?',ok:'PDF digital sai pela camada de texto: menos chamadas de visão, mesmo leitor para o resto.'}},
 {id:'leitor',nome:'OCR clássico × visão × híbrido',curto:'Leitor',
  main:Q('Lote misto (digital, escaneado, foto), prazo de 30 min, visão limitada a 2 chamadas. Qual leitor?',['Visão em tudo','OCR em tudo','Híbrido: OCR em tudo, visão só onde o OCR não basta'],2,'Visão não cabe no prazo; OCR sozinho manda as fotos inteiras para revisão.',{setup:{leitor:1},rotulo:'visão em tudo',ate:P=>P.s.n>=2,tempo:8,resultado:P=>`Lote de 1.000: ${min(lote(P.cfg).tempo)} min.`}),
  nar:Q('Onde o OCR clássico mais sofre neste lote?',['PDF digital','Foto de celular inclinada e com sombra','Escaneado limpo'],1,'Foto derruba o OCR; escaneado limpo ele lê bem.'),
  devil:Q('Então o híbrido é sempre melhor?',['Sim','Não: num lote homogêneo e limpo, OCR + layout já atinge a meta com menos peças; híbrido custa roteamento e dois leitores para operar','Sim, se for barato'],1,'Escolha pela composição do lote e pela meta medida.'),
  explica:'OCR clássico: barato, local, rápido, confiança por palavra; sofre com foto e lê em linhas. Visão: entende layout e foto; caro, lento, limite de concorrência, confiança não calibrada, preenche o ilegível. Híbrido: OCR em tudo, visão na fração difícil, concordância como confiança. Meça no seu lote: qual combinação atinge precisão, cobertura, prazo e custo.',
  reteste:Q('No híbrido, OCR e visão leem valores diferentes para o CNPJ. O que fazer?',['Ficar com a visão','Baixar a confiança do campo e mandar para revisão (ou desempatar por regra, como o DV)','Ficar com o OCR'],1,'Discordância é o sinal que o híbrido existe para produzir.'),
  tarefa:{texto:'Lote misto com prazo de <b>30 min</b>. Faça <b>10 documentos seguidos</b> sem campo errado gravado e com <b>no máximo 2</b> na revisão.',setup:{leitor:1},
   check:(P,b)=>{const h=ult(P,b,10);return !!h&&semErro(h)&&nRev(h)<=2&&lote(P.cfg).tempo<=SLA*60},dica:'Um leitor estoura o prazo; outro manda as fotos inteiras para gente.',ok:'OCR onde basta, visão onde rende: prazo, pouca revisão e um leitor conferindo o outro.'}},
 {id:'layout',nome:'Layout: tabelas, colunas, cabeçalho e rodapé',curto:'Layout',
  main:Q('OCR com texto linha a linha numa ficha em duas colunas. Qual o risco?',['Nenhum, o OCR leu os caracteres','A data de uma coluna ao lado do rótulo da outra, com confiança alta','O OCR recusa a página'],1,'Caractere certo, estrutura errada.',{setup:{leitor:0,layout:false},rotulo:'linha a linha',ate:P=>(P.c.erros||0)>=1,tempo:14,resultado:P=>`No ciclo de 10 documentos: ${lote(P.cfg).erros} campo(s) errado(s) gravado(s), ${lote(P.cfg).rev} na revisão.`}),
  nar:Q('Que regra pega o “Subtotal desta página” lido como total?',['Dígito verificador','Soma dos itens = total','Nenhuma'],1,'Por isso o subtotal vai para revisão; a data da coluna vizinha não tem regra.'),
  devil:Q('Com análise de layout ligada, posso desligar a validação, certo?',['Certo','Não: layout resolve estrutura, não caractere; o 383 do F-107 continua lá','Sim, o layout confere a soma'],1,'Cada etapa pega uma família de erro.'),
  explica:'Sem layout, o texto sai na ordem das linhas: colunas se intercalam, tabela vira sopa de números, rodapé repetido parece total. O erro vem com confiança alta porque os caracteres estão certos. Análise de layout (do motor de OCR, dedicada ou por template) recupera blocos, colunas e tabelas e remove cabeçalho/rodapé. Vale para OCR e para a camada de texto.',
  reteste:Q('A camada de texto de um PDF digital precisa de análise de layout?',['Não, é texto exato','Sim: exato nos caracteres, mas a ordem e as colunas podem estar erradas','Só se for escaneado'],1,'C-201 é digital e erra a data sem layout.'),
  tarefa:{texto:'Por custo, o leitor tem de ser <b>OCR clássico</b>. Faça <b>10 documentos seguidos</b> sem campo errado gravado, com <b>no máximo 3</b> na revisão.',setup:{leitor:0,layout:false},restricao:c=>c.leitor===0,
   check:(P,b)=>{const h=ult(P,b,10);return !!h&&semErro(h)&&nRev(h)<=3},dica:'Os caracteres estão certos. O que está errado é a ordem em que eles foram lidos.',ok:'Colunas e tabelas reconhecidas: a data certa ao lado do rótulo certo, e o total não é mais o subtotal.'}},
 {id:'validacao',nome:'Validação cruzada: DV de CNPJ/CPF, soma, datas',curto:'Validação',
  main:Q('O OCR leu o CNPJ 11.222.333/0001-81 como 11.222.383/0001-81, com 93%. Limiar 80, sem validação. O que acontece?',['Vai para revisão','É gravado','O OCR corrige sozinho'],1,'93% passa pelo limiar. O DV não fecha: só a regra pegaria.',{setup:{valida:false},rotulo:'sem validação',ate:P=>(P.c.erros||0)>=1,tempo:14,resultado:P=>`No ciclo de 10 documentos: ${lote(P.cfg).erros} campo(s) errado(s) gravado(s), ${lote(P.cfg).rev} na revisão.`}),
  nar:Q('O dígito verificador do CNPJ confere…',['Se o CNPJ existe na Receita','Se os 2 últimos dígitos batem com a conta módulo 11 dos anteriores','Se a empresa está ativa'],1,'É uma checagem de consistência, não de existência.'),
  devil:Q('DV válido, então o CNPJ está certo, certo?',['Certo','Não: um CNPJ válido de outra empresa passa; e raramente um erro de um dígito escapa. Confira com o cadastro de fornecedores','Só se a confiança for alta'],1,'Num teste por força bruta, cerca de 2 em mil erros de um dígito escaparam do DV do CPF; no CNPJ, menos ainda.'),
  explica:'Validação cruzada usa redundância: DV (dois dígitos módulo 11 no CNPJ e no CPF), soma dos itens = total, datas plausíveis, CNPJ no cadastro. Ela pega o erro confiante, que o limiar deixa passar. Só cobre o que tem redundância: fatura sem itens não tem soma; data válida trocada passa. Regra reprovada → revisão com o motivo.',
  reteste:Q('Fatura de serviço único, sem itens. O total foi lido errado com 95%. Que regra pega?',['Soma dos itens','Nenhuma das do palco: só limiar, concordância entre leitores ou amostra revisada','DV'],1,'Sem redundância, não há o que cruzar.'),
  tarefa:{texto:'A operação fixou o limiar em <b>no máximo 85%</b>. Faça <b>10 documentos seguidos</b> sem campo errado gravado.',setup:{valida:false},restricao:c=>c.limiar<=85,
   check:(P,b)=>{const h=ult(P,b,10);return !!h&&semErro(h)&&nRev(h)<=3},dica:'O erro que passa tem confiança alta. Que informação dentro do próprio número diz que ele está errado?',ok:'O DV não fecha e o CNPJ vai para revisão, mesmo com 93% de confiança.'}},
 {id:'limiar',nome:'Confiança, calibração e limiar de revisão',curto:'Limiar',
  main:Q('Visão, sem validação. Acertos e erros vêm com 90%. Que limiar separa?',['85%','95%','Nenhum: as faixas se sobrepõem'],2,'Limiar só separa o que a confiança separa.',{setup:{leitor:1,valida:false,limiar:50},rotulo:'confiança da visão',ate:P=>(P.c.erros||0)>=1,tempo:12,resultado:P=>{const m=metricas(P.s.hist.slice(-10));return m.maxErr==null?'—':`Erro mais confiante: ${m.maxErr}%; acerto menos confiante: ${m.minOk}%.`}}),
  nar:Q('Como saber se uma confiança está calibrada?',['Perguntando ao modelo','Comparando, num gabarito, a confiança com a taxa real de acerto (ou as faixas de acertos e erros)','Pela documentação'],1,'Calibração se mede, não se declara.'),
  devil:Q('Então suba o limiar até zerar os erros e pronto?',['Sim','Não: acima da faixa dos acertos, tudo vai para revisão; cobertura e custo pioram','Sim, revisão é barata'],1,'O limiar troca precisão por recall e custo.'),
  explica:'Limiar decide o que vai para gente. Só funciona se a confiança separar acertos de erros: OCR costuma separar razoavelmente, visão autodeclarada não, concordância do híbrido sim. Calibre por campo num gabarito; escolha o limiar pela precisão exigida e meça o recall que sobra. Reveja ao mudar leitor ou modelo.',
  reteste:Q('OCR: erro mais confiante 93%, acerto menos confiante 95%. Limiar?',['80%','Entre 93 e 95, por exemplo 95%','100%'],1,'Acima do pior erro, até o pior acerto.'),
  tarefa:{texto:'A validação cruzada <b>ainda não existe</b> neste fluxo. Faça <b>10 documentos seguidos</b> sem campo errado gravado, com <b>no máximo 3</b> na revisão.',setup:{leitor:1,valida:false,limiar:50},restricao:c=>!c.valida,
   check:(P,b)=>{const h=ult(P,b,10);return !!h&&semErro(h)&&nRev(h)<=3},dica:'Olhe na leitura do Lab a confiança do erro mais confiante e a do acerto menos confiante. Com este leitor, elas se separam?',ok:'Com um leitor cuja confiança separa acertos de erros, um limiar logo acima do pior erro segura tudo sem mandar o lote inteiro para gente.'}},
 {id:'medir',nome:'Medir por campo, custo, vazão e PII',curto:'Medir',
  main:Q('Limiar 100%. Precisão, recall e custo?',['100% · 100% · igual','Sem gravação automática: recall 0, custo ~4×','Precisão 0'],1,'Nada passa sem gente.',{setup:{limiar:100},rotulo:'limiar 100',ate:P=>(P.c.rev||0)>=3,tempo:10,resultado:P=>`Cobertura ${pc(lote(P.cfg).m.cob)}; ${n0(lote(P.cfg).custo)} UC por mil.`}),
  nar:Q('Recall (cobertura automática) de um campo é…',['Certos gravados sem humano / gravados sem humano','Certos gravados sem humano / campos no gabarito','Lidos certos / gabarito'],1,'Dividir pelos gravados sem humano dá a precisão; contar os lidos certos antes do limiar dá a exatidão do leitor.'),
  devil:Q('Uma acurácia média de 95% no lote basta para aprovar o pipeline?',['Basta','Não: separe por campo e por origem; 95% médio pode esconder um CNPJ com 70% em foto','Basta se o custo for baixo'],1,'O erro que custa caro mora numa família pequena.'),
  explica:'Meça contra um gabarito, por campo e por origem, após normalizar: exatidão (leitor), precisão (do que foi gravado sem humano) e recall (do que existe, quanto entrou certo sem humano). Custo por mil inclui a revisão humana, que tende a dominar. Tempo de lote respeita o gargalo. Logs com ids e motivos, não texto bruto; CPF mascarado.',
  reteste:Q('Por que a exatidão do leitor não muda quando você mexe no limiar?',['Muda sim','Porque mede a leitura antes da decisão de revisar','Porque é uma média'],1,'O limiar decide o destino, não o que foi lido.'),
  tarefa:{texto:'Depois de um incidente, alguém pôs o limiar em <b>100%</b> e ligou o <b>log de texto bruto</b>. Volte a <b>cobertura automática ≥ 90%</b> e <b>no máximo 15.000 UC por mil</b>, com <b>10 documentos seguidos</b> sem campo errado gravado e <b>sem CPF em log</b>.',setup:{limiar:100,mascara:false},
   check:(P,b)=>{const h=ult(P,b,10);if(!h||!semErro(h)||h.some(r=>r.pii))return false;const m=metricas(h);return m.cob>=0.9&&lote(P.cfg).custo<=CUSTOMAX},dica:'Olhe o recall de cada campo e onde está a confiança dos acertos. E o que o log guarda.',ok:'Limiar abaixo da faixa dos acertos (as regras seguram os erros), cobertura acima de 90%, custo dentro da meta e CPF mascarado.'}}],

diagnostico:[
 Q('Por que classificar o tipo antes de extrair?',['Para organizar pastas','Porque o tipo escolhe schema e regras; sem isso, campos espúrios entram com confiança alta','Para reduzir a resolução','Não sei'],1,'',{skill:'classifica'}),
 Q('PDF gerado por sistema deve ir ao OCR?',['Sempre','Não, se a camada de texto for boa: use o texto (com layout)','Só se tiver tabela','Não sei'],1,'',{skill:'camada'}),
 Q('Num lote grande e misto, com prazo, onde o modelo de visão costuma render mais?',['Em todos os documentos','Na fração que o OCR não resolve (foto, layout difícil)','Em nenhum','Não sei'],1,'',{skill:'leitor'}),
 Q('O DV de um CNPJ confere…',['Se a empresa existe','A consistência dos 2 últimos dígitos com os anteriores','O nome da empresa','Não sei'],1,'',{skill:'validacao'}),
 Q('Subir o limiar de confiança…',['Sempre melhora tudo','Troca recall (e custo de revisão) por precisão, até onde a confiança separa acertos de erros','Não muda nada','Não sei'],1,'',{skill:'limiar'})],

final:{pergunta:Q('Palco: sem classificar, tudo rasterizado para a visão, texto linha a linha, sem validação, limiar 50%, texto bruto no log, 2 workers. Por onde começar?',['Trocar de modelo de visão','Rotear (tipo e camada), escolher leitor por fração, layout, validação, limiar calibrado e logs mascarados','Mais workers'],1,'São erros de rota, de leitor, de estrutura, de conferência, de decisão e de privacidade: cada um tem sua correção.',{setup:{classifica:false,camada:false,leitor:1,layout:false,valida:false,limiar:50,mascara:false,par:2},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Lote misto de contas a pagar e cadastro. Faça <b>10 documentos seguidos</b> com: <b>nenhum campo errado gravado</b>, CPF extraído de toda ficha, <b>no máximo 2</b> na revisão, <b>nenhum CPF em log</b>, e o lote de 1.000 estimado em <b>até 30 min</b> e <b>até 15.000 UC</b>.',setup:{classifica:false,camada:false,leitor:1,layout:false,valida:false,limiar:50,mascara:false,par:2},
  check:(P,b)=>{const h=ult(P,b,10);if(!h)return false;const L=lote(P.cfg);return semErro(h)&&nRev(h)<=2&&h.every(r=>!r.pii&&!r.falta.length)&&L.tempo<=SLA*60&&L.custo<=CUSTOMAX},
  dica:'Comece pelo que é mais barato: o que é o documento e se ele precisa ser lido. Depois leitor, estrutura, conferência e decisão. E o log.',ok:'Rota certa, leitor por fração, layout, regras, limiar e logs: zero erro gravado, pouca revisão, dentro do prazo e do custo, sem CPF exposto.'}},

casos:[
 {tipo:'percurso',titulo:'Cases (hipotéticos)',intro:'Situações fictícias para treinar o raciocínio.',itens:[
  {nome:'O fornecedor que mudou o modelo da fatura',resumo:'Template por posição, sem alerta.',passos:[
   {fase:'Sintoma',d:'A taxa de revisão do campo total de um fornecedor sobe de 2% para 60% numa segunda-feira.'},
   {fase:'Causa',d:'O fornecedor mudou o layout; o template lia a posição antiga. Com a validação de soma, os erros foram para revisão em vez de entrar.'},
   {fase:'Correção',d:'Alerta por taxa de revisão por fornecedor e campo; fallback para o leitor genérico quando o template falha; gabarito com amostra do novo modelo.'}],
   fim:'A validação evitou o dano; a métrica por fornecedor encurtou o diagnóstico.'},
  {nome:'A conta que dobrou',resumo:'Visão em tudo “porque é melhor”.',passos:[
   {fase:'Sintoma',d:'Custo mensal de leitura dobra e o lote noturno passa do prazo.'},
   {fase:'Causa',d:'Metade do lote era PDF digital mandado à visão; o limite de concorrência fazia os workers esperarem.'},
   {fase:'Correção',d:'Detecção de camada de texto por página e OCR com layout para escaneado limpo; visão só em foto e em discordância.'}],
   fim:'Mesmo nível de qualidade medido no gabarito, com uma fração das chamadas de visão.'},
  {nome:'O CPF no índice de logs',resumo:'Depuração com payload completo.',passos:[
   {fase:'Sintoma',d:'Auditoria interna acha CPFs na ferramenta de busca de logs.'},
   {fase:'Causa',d:'Um log de depuração gravava o texto bruto extraído das fichas.'},
   {fase:'Correção',d:'Log só com ids, rota, confianças e motivos; máscara como rede de proteção; retenção e expurgo do índice antigo; teste automatizado que procura padrões de CPF nos logs de teste.'}],
   risco:'Mascarar no log não resolve cópias em traces, filas de erro e prompts salvos.'}]},
 {tipo:'acordeao',titulo:'Perguntas de entrevista',itens:[
  ['Desenhe um pipeline para 50 mil faturas por dia de 2 mil fornecedores.','<p>Classificação (com “outro”), camada de texto por página, OCR com layout para escaneado, visão para foto e discordância, schema por tipo com confiança e evidência por campo, validação (DV, soma, datas, cadastro), limiar por campo calibrado, revisão com imagem da região, métricas por campo/origem/fornecedor, custo por mil com gente, gargalos e retry, PII.</p>'],
  ['Como você escolhe o limiar?','<p>Num gabarito rotulado, por campo: precisão exigida pelo negócio → menor limiar que a atinge → recall e custo de revisão resultantes. Reavalia quando muda leitor, modelo ou fornecedor.</p>'],
  ['O modelo devolve confiança 0,9 em tudo. E agora?','<p>Não usa essa confiança para decidir. Troca por sinais verificáveis: concordância com o OCR, regras cruzadas, e mede o resultado no gabarito.</p>'],
  ['Por que precisão e recall por campo, e não acurácia do documento?','<p>Erros têm custos diferentes por campo (CNPJ errado paga a pessoa errada; descrição errada incomoda). O limiar e a revisão são por campo; a métrica precisa ser também.</p>']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Multimodal (imagem e PDF no pedido) · Saída estruturada (schema e validação) · Evals (gabarito)'],['Dependentes','Classificação · Camada de texto · OCR × visão × híbrido · Layout · Schema com confiança e evidência'],['Avançados','Validação cruzada (DV, soma, datas) · Calibração e limiar · Métricas por campo · Custo e vazão em lote · PII em logs']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['Camada de texto','Texto (caracteres + posição) guardado no PDF; ausente em página escaneada.'],
  ['OCR','Reconhecimento óptico de caracteres: pixels → texto com posição e confiança.'],
  ['Análise de layout','Recuperar blocos, colunas, tabelas, cabeçalho e rodapé da página.'],
  ['DV','Dígito verificador: dígitos finais calculados (módulo 11 no CNPJ e no CPF) a partir dos anteriores.'],
  ['Gabarito','Conjunto de documentos com os valores corretos rotulados por pessoas.'],
  ['Calibração','Quanto a confiança declarada corresponde à taxa real de acerto.'],
  ['Cobertura automática','Recall do que foi gravado sem humano.'],
  ['UC','Unidade de custo fictícia usada no palco.']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Chunking avançado”: o texto extraído vira trechos para RAG','Lab “Evals”: gabarito, amostragem e regressão','Lab “Guardrails”: dados pessoais e políticas','Lab “Observabilidade de LLM”: métricas por rota em produção']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://tesseract-ocr.github.io/">Tesseract OCR · documentação</a>','<a href="https://pdfbox.apache.org/">Apache PDFBox</a>','<a href="https://poppler.freedesktop.org/">Poppler (pdftotext)</a>','<a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm">Lei nº 13.709/2018 (LGPD)</a>','Receita Federal: cálculo do DV do CNPJ e CNPJ alfanumérico (IN RFB nº 2.229/2024)','<a href="../ia-multimodal/">Lab Multimodal</a> · <a href="../saida-estruturada/">Lab Saída estruturada</a>']}]
});
})();
