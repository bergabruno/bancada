/* Tema: entrada multimodal em LLMs — blocos image/document, base64 × URL × arquivo enviado, custo em tokens × resolução,
   recorte e redimensionamento, PDF como texto + imagem das páginas, erros típicos de visão, extração validada e RAG multimodal. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- Números ILUSTRATIVOS da simulação ----------
   Não são limites nem preços de nenhum modelo. O formato da regra é o que importa:
   custo cresce com a área processada; acima de um lado máximo o provedor reduz a imagem;
   texto pequeno demais na imagem processada vira leitura errada. */
const LIM=1600;      // lado maior que o "modelo" processa (ilustrativo); acima disso a imagem é reduzida
const PXT=750;       // pixels por token de imagem (ilustrativo)
const OKL=12;        // altura da letra miúda na imagem processada para ler com segurança (px, ilustrativo)
const MIDL=8;        // abaixo disso, ilegível (px, ilustrativo)
const BPX=0.3;       // bytes por pixel do arquivo de imagem (ilustrativo)
const TXT=600;       // tokens do texto de uma página (ilustrativo)
const PSRV=1600;     // tokens da imagem de página gerada pelo provedor no bloco document (ilustrativo)
const PDFMB=[0,0.2,2.5,0]; // tamanho do arquivo PDF (MB): digital 0,2; escaneado 2,5 (ilustrativo)
const CYC=3;         // um documento novo a cada 3 s simulados
const MBMAX=1;       // meta de produto: no máximo 1 MB enviado por conversa
const TOKMAX=2000;   // meta de produto: no máximo 2.000 tokens de anexo por pedido
const CONVMAX=6000;  // meta de produto: no máximo 6.000 tokens de anexo por conversa

/* fontes de imagem: tamanho original (w×h), altura da letra miúda no original (l) e região útil para recorte (cw×ch) */
const SRC={
 foto:{w:4000,h:3000,l:24,cw:1500,ch:2700,nome:'foto do cupom'},
 tela:{w:2560,h:1600,l:14,cw:1000,ch:700,nome:'print de tela'},
 pag:{w:2480,h:3508,l:30,cw:2480,ch:1200,nome:'página renderizada'}};
const TIPOS=['Foto de cupom','PDF digital','PDF escaneado','Print de tela'];
const FONTES=['base64 no corpo','URL','arquivo enviado (file_id)'];
const MODOS=['só o texto extraído','bloco document (texto + páginas)','páginas como imagem (render próprio)'];
const PERG=['ler campos (data, total)','contar itens','ler célula de tabela'];
const n0=v=>Math.round(v).toLocaleString('pt-BR');
const mb=v=>v<0.01?'~0 MB':v.toFixed(2).replace('.',',')+' MB';
const px=v=>v.toFixed(1).replace('.',',')+' px';

function img(c,s){
 const w=c.recorte?s.cw:s.w,h=c.recorte?s.ch:s.h,L=Math.max(w,h);
 const S=Math.min(L,c.res),E=Math.min(S,LIM),fs=S/L,fe=E/L;
 const sw=Math.round(w*fs),sh=Math.round(h*fs),ew=Math.round(w*fe),eh=Math.round(h*fe);
 return {w,h,sw,sh,ew,eh,tok:Math.ceil(ew*eh/PXT),letra:s.l*fe,mb:sw*sh*BPX/1e6,reduz:S>LIM}}

/* ---------- modelo determinístico: a configuração decide o resultado de cada documento ---------- */
function calc(c){
 const pdf=c.tipo===1||c.tipo===2,esc=c.tipo===2;
 const via=!pdf?'img':c.pdfModo===0?'texto':c.pdfModo===1?'doc':'img';
 const r={pdf,esc,via,letra:null,reduz:false};
 if(via==='img'){Object.assign(r,img(c,c.tipo===0?SRC.foto:c.tipo===3?SRC.tela:SRC.pag));r.leg=r.letra>=OKL?'ok':r.letra>=MIDL?'mid':'fail'}
 else if(via==='texto'){r.tok=esc?20:TXT;r.mb=0.003;r.leg=esc?'vazio':'ok'}
 else{r.tok=(esc?0:TXT)+PSRV;r.mb=PDFMB[c.tipo];r.leg='ok'}
 r.fonte=via==='texto'?'texto':['base64','url','arquivo'][c.fonte];
 r.falha=r.fonte==='url'&&!c.urlOk;
 r.mbConv=r.fonte==='base64'?r.mb*4/3*c.turnos:r.fonte==='arquivo'?r.mb:r.fonte==='texto'?r.mb*c.turnos:0;
 r.tokConv=r.tok*c.turnos;
 let ext,mot;
 if(r.leg==='vazio'){ext='ilegivel';mot='PDF escaneado não tem camada de texto: o modelo recebeu texto vazio'}
 else if(r.leg==='fail'){ext='ilegivel';mot='letra de '+px(r.letra)+' na imagem processada: ilegível'}
 else if(c.pergunta===2&&via==='texto'){ext='errado';mot='o texto extraído perdeu as colunas da tabela'}
 else if(c.pergunta===1&&!c.lista){ext='errado';mot='contagem direta na imagem errou o número de itens'}
 else if(c.pergunta===2&&!c.lista){ext='errado';mot='leitura espacial sem transcrever: valor da linha vizinha'}
 else if(r.leg==='mid'){ext='errado';mot='letra de '+px(r.letra)+': dígitos trocados (8 ↔ 3, 1 ↔ 7)'}
 else{ext='certo';mot='leitura correta'}
 r.ext=ext;r.mot=mot;
 if(r.falha){r.dest='falha';r.res='fail';r.mot='a API não consegue baixar a URL interna'}
 else if(ext==='certo'){r.dest='certo';r.res='ok'}
 else if(c.valida){r.dest='rev';r.res='mid'}
 else{r.dest='errado';r.res='fail'}
 r.verif=!!c.valida;
 return r}

function registra(P,r){const s=P.s;s.n++;s.last=r;s.hist.push(r);if(s.hist.length>20)s.hist.shift();
 if(r.dest==='certo')P.count('certos');else if(r.dest==='rev')P.count('rev');else if(r.dest==='errado')P.count('errados');else P.count('falhas');
 P.count('docs');P.win('docs',r.res);
 P.log(r.dest==='certo'?'gravado':r.dest==='rev'?'revisao-humana':r.dest==='errado'?'gravado-errado':'pedido-falhou',{tok:r.tok,letra:r.letra==null?null:+r.letra.toFixed(1),motivo:r.mot});
 P.flash(r.dest==='certo'?'sis':r.dest==='rev'?'rev':r.dest==='errado'?'sis':'api',r.res==='ok'?'on':r.res==='mid'?'mid':'alert')}

function documento(P){const c=P.cfg,r=calc(c);
 const tk=r.ext==='certo'?'ok':r.ext==='errado'?'mid':'fail';
 const depois=()=>P.send('req','api','ok',()=>P.send('api','ext',tk,()=>{
   if(c.valida)P.send('ext','val',tk,()=>P.send('val',r.dest==='certo'?'sis':'rev',r.dest==='certo'?'ok':'mid',()=>registra(P,r)));
   else P.send('ext','sis',r.dest==='certo'?'ok':'fail',()=>registra(P,r))}));
 if(r.via==='texto'){P.send('doc','txt',r.esc?'mid':'ok',()=>P.send('txt','req',r.esc?'fail':'ok',depois));return}
 P.send('doc','prep','ok',()=>{
  if(r.fonte==='base64')P.send('prep','req','ok',depois);
  else P.send('prep','orig','ok',()=>P.send('orig','req',r.falha?'fail':'ok',()=>{if(r.falha){P.send('req','api','blocked',()=>registra(P,r))}else depois()}))})}

const palco={
 nodes:[
  {id:'doc',label:'Documento',x:.1,y:.16},{id:'prep',label:'Preparo',x:.36,y:.16},{id:'req',label:'Pedido',x:.62,y:.16},{id:'api',label:'Modelo',x:.88,y:.16},
  {id:'txt',label:'Texto PDF',x:.1,y:.5},{id:'orig',label:'Origem',x:.36,y:.5},{id:'val',label:'Validação',x:.62,y:.5},{id:'ext',label:'Extração',x:.88,y:.5},
  {id:'rev',label:'Revisão',x:.36,y:.84},{id:'sis',label:'Sistema',x:.62,y:.84}],
 edges:[{from:'doc',to:'prep'},{from:'prep',to:'req',show:c=>!(c.tipo===1||c.tipo===2)||c.pdfModo>0},{from:'req',to:'api'},
  {from:'doc',to:'txt',show:c=>(c.tipo===1||c.tipo===2)&&c.pdfModo===0},{from:'txt',to:'req',show:c=>(c.tipo===1||c.tipo===2)&&c.pdfModo===0},
  {from:'prep',to:'orig',show:c=>c.fonte>0},{from:'orig',to:'req',dash:true,show:c=>c.fonte>0},
  {from:'api',to:'ext'},{from:'ext',to:'val',show:c=>c.valida},{from:'val',to:'sis',show:c=>c.valida},{from:'val',to:'rev',show:c=>c.valida},
  {from:'ext',to:'sis',show:c=>!c.valida}],
 defaults:{tipo:0,res:1400,recorte:true,fonte:2,urlOk:true,turnos:3,pdfModo:1,pergunta:0,lista:true,valida:true},
 controls:[
  {type:'range',key:'tipo',label:'Entrada',min:0,max:3,step:1,fmt:v=>TIPOS[v]},
  {type:'range',key:'res',label:'Lado maior enviado (máx.)',min:400,max:4000,step:200,fmt:v=>n0(v)+' px'},
  {type:'toggle',key:'recorte',label:'Recorta a região útil antes',onTxt:'sim (só o cupom/painel/tabela)',offTxt:'não (imagem inteira)'},
  {type:'range',key:'fonte',label:'Como o arquivo vai',min:0,max:2,step:1,fmt:v=>FONTES[v]},
  {type:'toggle',key:'urlOk',label:'URL acessível pela API',onTxt:'pública/assinada',offTxt:'interna (só na rede da empresa)'},
  {type:'range',key:'turnos',label:'Turnos na conversa',min:1,max:8,step:1,fmt:v=>v+(v>1?' pedidos':' pedido')},
  {type:'range',key:'pdfModo',label:'PDF vai como',min:0,max:2,step:1,fmt:v=>MODOS[v]},
  {type:'range',key:'pergunta',label:'Pergunta',min:0,max:2,step:1,fmt:v=>PERG[v]},
  {type:'toggle',key:'lista',label:'Pede transcrição/lista antes',onTxt:'sim (conta e soma no código)',offTxt:'não (pede só a resposta)'},
  {type:'toggle',key:'valida',label:'Valida o JSON extraído',onTxt:'schema + soma dos itens = total',offTxt:'grava direto'}],
 presets:[
  {label:'Saudável',cfg:{}},
  {label:'Foto crua 4000 px',cfg:{recorte:false,res:4000}},
  {label:'Print sem recorte, sem validar',cfg:{tipo:3,recorte:false,res:2600,valida:false}},
  {label:'Escaneado como texto',cfg:{tipo:2,pdfModo:0}},
  {label:'Contar sem listar',cfg:{pergunta:1,lista:false}},
  {label:'Tabela de PDF via texto',cfg:{tipo:1,pdfModo:0,pergunta:2}},
  {label:'URL interna',cfg:{fonte:1,urlOk:false}},
  {label:'base64 em 8 turnos',cfg:{fonte:0,turnos:8,recorte:false,res:4000}}],
 counters:[
  {key:'tC',label:'Tokens do anexo/pedido',get:P=>n0(calc(P.cfg).tok),dep:['docs'],tone:'mid'},
  {key:'mC',label:'Enviado na conversa',get:P=>mb(calc(P.cfg).mbConv),dep:['docs']},
  {key:'certos',label:'Gravados certos'},
  {key:'rev',label:'Revisão humana',tone:'mid'},
  {key:'errados',label:'Gravados errados',tone:'fail'},
  {key:'falhas',label:'Pedidos que falharam',tone:'fail'}],
 windows:[{key:'docs',label:'Documentos (mais recente à direita)',size:10}],
 legend:[['ok','extraído certo e gravado'],['mid','leitura duvidosa ou errada, segurada para revisão'],['fail','gravado errado ou pedido que falhou'],['mute','pedido barrado (URL inacessível)']],
 configNome:'preparo + pedido à Messages API (simulação)',
 init(P){return {n:0,hist:[],last:null}},
 tick(P,dt){P.every('d',CYC,()=>documento(P))},
 paint(P){const c=P.cfg,r=calc(c),l=P.s.last;
  P.node('doc',{st:'on',sub:c.tipo===0?'foto 4000px':c.tipo===3?'print 2560px':c.tipo===1?'PDF digital':'PDF escaneado'});
  P.node('prep',{st:r.via==='texto'?'off':r.via==='doc'?'idle':(r.leg==='ok'?'on':r.leg==='mid'?'mid':'alert'),sub:r.via==='texto'?'—':r.via==='doc'?'PDF inteiro':(r.sw+'×'+r.sh)});
  P.node('txt',{st:r.via!=='texto'?'off':r.esc?'alert':'on',sub:r.via!=='texto'?'—':r.esc?'sem texto':'camada texto'});
  P.node('orig',{st:c.fonte===0||r.via==='texto'?'off':r.falha?'alert':'on',sub:r.via==='texto'?'—':c.fonte===0?'base64 inline':c.fonte===1?(c.urlOk?'URL':'URL bloqueada'):'file_id'});
  P.node('req',{st:r.falha?'alert':'on',sub:r.via==='img'?'image + text':r.via==='doc'?'document+text':'só text'});
  P.node('api',{st:r.falha?'alert':r.reduz?'mid':'on',sub:r.reduz?'reduz '+r.ew+'px':n0(r.tok)+' tokens'});
  P.node('ext',{st:r.ext==='certo'?'on':r.ext==='errado'?'mid':'alert',sub:r.via==='img'&&r.letra!=null?'letra '+px(r.letra):r.ext==='certo'?'JSON ok':'JSON suspeito'});
  P.node('val',{st:c.valida?'on':'off',sub:c.valida?'soma = total':'desligada'});
  P.node('rev',{st:(P.c.rev||0)>0?'mid':'idle',sub:'fila '+(P.c.rev||0)});
  P.node('sis',{st:(P.c.errados||0)>0?'alert':'on',sub:(P.c.certos||0)+' ok · '+(P.c.errados||0)+' err'})},
 configText(c){const r=calc(c),L=[];
  L.push('# preparo (simulação)');
  if(r.via==='texto')L.push('PDFTextStripper → texto da página'+(r.esc?'   # escaneado: sai vazio':''));
  else if(r.via==='doc')L.push('PDF inteiro, sem pré-processar (o provedor gera texto + imagem das páginas)');
  else{L.push('recorte: '+(c.recorte?'região útil '+r.w+'×'+r.h:'nenhum (imagem inteira '+r.w+'×'+r.h+')'));
   L.push('redimensiona: lado maior ≤ '+c.res+' px → envia '+r.sw+'×'+r.sh+(r.reduz?'  # acima do limite: o provedor reduz para '+r.ew+'×'+r.eh:''))}
  L.push('# pedido (Messages API)');
  const src=r.fonte==='base64'?(r.via==='doc'?'{"type": "base64", "media_type": "application/pdf", "data": "<base64 sem quebras>"}':'{"type": "base64", "media_type": "image/png", "data": "<base64 sem quebras>"}')
   :r.fonte==='url'?'{"type": "url", "url": "https://'+(c.urlOk?'arquivos.exemplo.test/assinada/...':'intranet.exemplo.local/...')+'"}'
   :'{"type": "file", "file_id": "file_..."}   # POST /v1/files uma vez';
  if(r.via==='texto')L.push('content: [{"type": "text", "text": "<texto extraído>\\n\\n<pergunta>"}]');
  else L.push('content: [{"type": "'+(r.via==='doc'?'document':'image')+'", "source": '+src+'},');
  if(r.via!=='texto')L.push('          {"type": "text", "text": "<pergunta>"}]');
  L.push('pergunta: '+PERG[c.pergunta]+(c.pergunta>0?(c.lista?' — "transcreva cada linha antes; a conta é feita no código"':' — "responda só o número"'):''));
  L.push('output_config.format: json_schema {data, estabelecimento, itens[], total, legivel}');
  L.push(c.valida?'validação: schema + soma(itens) == total + data plausível → senão fila de revisão':'validação: nenhuma (grava o que vier)');
  L.push('# custo (ilustrativo): '+n0(r.tok)+' tokens de anexo × '+c.turnos+' turno(s) = '+n0(r.tokConv)+'; enviado na conversa: '+mb(r.mbConv)+(r.fonte==='base64'&&c.turnos>1?'  # base64 reenvia os bytes a cada turno':''));
  return L.join('\n')},
 leitura(P){const c=P.cfg,r=calc(c),t=[];
  if(r.falha)return 'A URL aponta para a rede interna: quem baixa o arquivo é a API, não o seu backend. <b>O pedido falha</b> antes de o modelo ver qualquer pixel.';
  if(r.via==='img'){
   t.push(`O modelo processa <b>${r.ew}×${r.eh}</b> (${n0(r.tok)} tokens de anexo, ilustrativo). A letra miúda fica com <b>${px(r.letra)}</b>: ${r.leg==='ok'?'legível':r.leg==='mid'?'no limite, dígitos trocam':'ilegível'}.`);
   if(r.reduz)t.push(`Você mandou ${r.sw}×${r.sh}, mas acima de ${LIM} px (limite ilustrativo) a imagem é reduzida: os pixels extras custam banda e não melhoram a leitura.`);
   if(!c.recorte&&r.leg!=='ok')t.push('Recortar a região útil faz a mesma letra ocupar mais pixels sem aumentar o custo.')}
  else if(r.via==='texto')t.push(r.esc?'PDF escaneado é uma foto dentro do PDF: a extração de texto devolve <b>vazio</b>.':`Só o texto extraído: barato (${n0(r.tok)} tokens), mas gráficos somem e tabelas perdem as colunas.`);
  else t.push(`Bloco <code>document</code>: o provedor usa o texto e uma imagem de cada página (${n0(r.tok)} tokens por página, ilustrativo).`);
  t.push(r.ext==='certo'?'Extração correta.':`Extração <b>${r.ext==='errado'?'errada':'sem leitura'}</b>: ${r.mot}. `+(c.valida?'A validação segura o registro para revisão humana.':'<b>Sem validação, vai direto para o sistema.</b>'));
  if(c.turnos>1)t.push(`Conversa de ${c.turnos} turnos: ${n0(r.tokConv)} tokens de anexo (a imagem continua no contexto a cada pedido) e ${mb(r.mbConv)} enviados.`);
  return t.join(' ')}
};

/* ---------- helpers de prova ---------- */
const ult=(P,b,n)=>{const novos=P.s.n-((b&&b.s&&b.s.n)||0);return novos>=n?P.s.hist.slice(-n):null};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Bloco de conteúdo','A mensagem do usuário pode ser uma lista de blocos tipados: <code>text</code>, <code>image</code>, <code>document</code>.','Imagem e PDF não são “anexos” fora do prompt: entram no mesmo array <code>content</code> e consomem contexto como texto. A documentação recomenda pôr o bloco do arquivo <b>antes</b> do texto da pergunta.','Uma pasta com a folha de pergunta grampeada atrás da foto.','<code>[{"type":"image","source":{...}}, {"type":"text","text":"Qual o total?"}]</code>'],
 ['Fonte (source)','De onde vêm os bytes: <code>base64</code> (no corpo), <code>url</code> (a API baixa) ou <code>file</code> (um <code>file_id</code> enviado antes pela Files API).','base64 é autocontido, mas reenvia o arquivo em todo pedido e incha o corpo em ~33% (4 caracteres para cada 3 bytes). URL deixa o corpo leve, mas a API precisa alcançar o endereço e o conteúdo deve ser o mesmo nos turnos seguintes. <code>file_id</code>: sobe uma vez, referencia muitas.','Mandar o livro pelo correio × mandar o link × deixar na biblioteca e passar o número de chamada.','<code>{"type":"file","file_id":"file_..."}</code>'],
 ['Tokens de imagem','A imagem vira tokens de entrada proporcionais à <b>área</b> processada (largura × altura), não ao “conteúdo”.','Uma foto de parede branca e uma de planilha do mesmo tamanho custam igual. Acima do tamanho máximo do modelo, o provedor reduz a imagem antes; o limite e a fórmula atual estão na documentação de visão. Para saber o custo real, conte com <code>/v1/messages/count_tokens</code>.','Frete por metro quadrado da caixa, não pelo valor do que vai dentro.','Ilustrativo: 1600×1200 ≈ 2.560 tokens; 778×1400 ≈ 1.453.'],
 ['Resolução efetiva','O que importa é quantos pixels a informação ocupa <b>na imagem que o modelo processa</b>.','Mandar 4000 px não ajuda se o modelo reduz para o limite; letra de 24 px no original vira ~10 px. Recortar a região útil antes da redução preserva a letra sem pagar pela parede em volta.','Ampliar a foto inteira não deixa a placa ao fundo legível; chegar mais perto, sim.','Foto 4000×3000 → limite 1600 (ilustrativo): letra 24 px vira 9,6 px.'],
 ['PDF como documento','Bloco <code>document</code> com <code>media_type: application/pdf</code>.','O provedor usa o texto extraído <b>e</b> uma imagem de cada página. Gráficos e layout sobrevivem; o custo por página é texto + imagem. As páginas são rasterizadas do lado do provedor em tamanho que você não controla.','Ler o texto e olhar a página ao mesmo tempo.','<code>{"type":"document","source":{"type":"base64","media_type":"application/pdf","data":"..."}}</code>'],
 ['Erros típicos de visão','Texto pequeno, contagem de muitos itens e leitura espacial (qual valor está em qual coluna ou ao lado de quê).','Mitigações: mais pixels na região (recorte), pedir transcrição ou lista antes da resposta e fazer conta e contagem no código, pedir coordenadas em pixels quando precisar de posição.','Contar carneiros de relance × apontar um por um.','“Quantos itens?” → “23” (errado) × lista de 22 linhas → <code>itens.size()</code>.'],
 ['Extração validada','JSON com schema (saída estruturada) + checagens de negócio no seu código.','O schema garante o formato, não a verdade: um total lido errado é um número válido. Cruzar campos (soma dos itens = total, data plausível) pega boa parte das leituras erradas e manda para revisão.','Conferir a soma da nota antes de reembolsar.','<code>itens.sum() != total → revisão</code>']];

const PREP_JAVA=`// JDK puro: recorta a região útil e limita o lado maior antes de enviar
BufferedImage original = ImageIO.read(new File("cupom.jpg"));
BufferedImage regiao = original.getSubimage(x, y, w, h);      // recorte
double f = Math.min(1.0, 1400.0 / Math.max(w, h));             // nunca amplia
int nw = (int) Math.round(w * f), nh = (int) Math.round(h * f);
BufferedImage menor = new BufferedImage(nw, nh, BufferedImage.TYPE_INT_RGB);
Graphics2D g = menor.createGraphics();
g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,
                   RenderingHints.VALUE_INTERPOLATION_BILINEAR);
g.drawImage(regiao, 0, 0, nw, nh, null);
g.dispose();
ByteArrayOutputStream out = new ByteArrayOutputStream();
ImageIO.write(menor, "png", out);
String b64 = Base64.getEncoder().encodeToString(out.toByteArray()); // sem quebras de linha`;

const VALID_JAVA=`record Item(String descricao, BigDecimal valor) {}
record Cupom(LocalDate data, String estabelecimento, List<Item> itens,
             BigDecimal total, boolean legivel) {}

Optional<String> problema(Cupom c) {
  if (!c.legivel()) return Optional.of("modelo marcou como ilegível");
  BigDecimal soma = c.itens().stream().map(Item::valor)
                     .reduce(BigDecimal.ZERO, BigDecimal::add);
  if (soma.compareTo(c.total()) != 0) return Optional.of("soma " + soma + " ≠ total " + c.total());
  if (c.data().isAfter(LocalDate.now())) return Optional.of("data no futuro");
  return Optional.empty();   // vazio = pode gravar
}`;

window.TEMA={
id:'ia-multimodal',titulo:'Multimodal: imagens e documentos',curto:'Multimodal',alvo:4,
premissa:'Nível assumido: dev Java que já chama uma API de LLM, conhece prompt e contexto (lab “Prompt e context engineering”) e saída estruturada (lab “Saída estruturada”). Formatos de bloco (image, document, base64, url, file) conferidos na skill claude-api em dez/2026. Lado máximo, pixels por token, legibilidade e tamanhos de arquivo do palco são ILUSTRATIVOS: a fórmula e os limites reais dependem do modelo e estão na documentação de visão. O app de reembolso é fictício.',
palco,
inicio:{titulo:'Uma imagem também é prompt. E custa por pixel.',
 lead:'Foto de cupom, print de tela, PDF de fatura: o modelo lê tudo isso se o arquivo entrar no pedido como bloco de conteúdo. O difícil não é a chamada; é decidir <b>como</b> o arquivo vai (base64, URL ou arquivo enviado), <b>quantos pixels</b> mandar, se o PDF vai como texto, como imagem ou como os dois, que perguntas o modelo erra com frequência e como impedir que uma leitura errada vire dado no sistema.',
 pontos:[['Como entra','Blocos <code>image</code> e <code>document</code> no array <code>content</code>, antes da pergunta. A fonte é base64 no corpo, URL que a API baixa ou <code>file_id</code> de um upload prévio.'],
  ['Quanto custa','Tokens proporcionais à área processada. Acima do lado máximo do modelo, a imagem é reduzida: pixels a mais custam banda, não compram leitura. Recortar a região útil vale mais que aumentar a resolução.'],
  ['Onde erra','Letra pequena na imagem processada, contagem de muitos itens, leitura espacial em tabelas e gráficos, PDF escaneado tratado como texto.'],
  ['Como não gravar lixo','Saída estruturada garante o formato; validação de negócio no código (soma = total, data plausível) e fila de revisão garantem que leitura duvidosa não vire registro.']]},
labIntro:'Troque a entrada (foto, PDF digital, PDF escaneado, print), a resolução, o recorte, a fonte do arquivo, o modo do PDF, a pergunta e a validação. Compare “Tokens do anexo”, “Enviado na conversa” e para onde cada documento vai. Todos os números são ilustrativos.',

context:[
 {titulo:'Foto crua, gravada direto',cfg:{recorte:false,res:4000,valida:false},texto:'App de reembolso fictício: o funcionário fotografa o cupom com o celular e o backend manda a foto inteira, 4000×3000, pedindo data e total. Nada confere o resultado.',olhe:'“Gravados errados” subindo e a letra em ~9,6 px na Extração.',foco:['doc','api','sis']},
 {titulo:'Mais pixels não compram leitura',cfg:{recorte:false,res:4000},texto:'Alguém liga a validação e as leituras erradas param de entrar: vão para revisão. Mas por que erram? O modelo reduz a foto ao lado máximo (ilustrativo 1600 px); o cupom ocupa uma faixa estreita e a letra miúda fica pequena demais.',olhe:'Modelo violeta (“reduz a…”) e a fila de Revisão crescendo.',foco:['api','val','rev']},
 {titulo:'Recortar e redimensionar',cfg:{},texto:'O backend recorta só o cupom e limita o lado maior em 1.400 px. A mesma letra passa de ~10 px para ~12 px e o pedido fica <b>mais barato</b>: menos área, menos tokens.',olhe:'Tokens do anexo caem e Gravados certos sobem.',foco:['prep','api','sis']},
 {titulo:'PDF escaneado tratado como texto',cfg:{tipo:2,pdfModo:0},texto:'Faturas em PDF: o pipeline extrai o texto e manda só ele, porque é barato. Funciona nos PDFs digitais; nos escaneados, o texto sai vazio.',olhe:'Texto PDF vermelho (“sem texto”) e tudo indo para revisão.',foco:['doc','txt','req']},
 {titulo:'Contar de relance',cfg:{pergunta:1,lista:false},texto:'Nova regra: reembolso só até 20 itens. O prompt pergunta “quantos itens tem o cupom?”. Imagem legível, e a contagem ainda sai errada.',olhe:'Extração violeta com imagem legível.',foco:['ext','val']},
 {titulo:'Conversa longa com o arquivo enviado uma vez',cfg:{turnos:6},texto:'O funcionário faz 6 perguntas sobre o mesmo cupom. O arquivo foi enviado uma vez e cada turno só cita o <code>file_id</code>. A imagem continua ocupando contexto (e tokens) a cada pedido, mas os bytes não viajam de novo.',olhe:'“Enviado na conversa” baixo mesmo com 6 turnos.',foco:['orig','req']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Usar imagens e documentos como entrada de um LLM: o arquivo entra no pedido como bloco de conteúdo, vira tokens e o modelo responde em texto (ou JSON). Aqui o recorte é o <b>caminho do arquivo até uma resposta confiável</b>: transporte, custo, preparo, PDF, perguntas difíceis e validação.</p>'],
  ['Pré-requisitos','<ul><li><b>Prompt e context engineering</b>: o que entra no contexto e em que ordem.</li><li><b>Saída estruturada</b>: JSON Schema, validação e retry. Aqui a novidade é <i>o que</i> validar quando a fonte é uma imagem.</li><li><b>RAG</b>: ingestão, chunking e citação, para a seção de RAG multimodal.</li></ul>'],
  ['Labs vizinhos','<ul><li><b>Tokenização e custo</b>: tokens de texto; aqui, tokens de imagem.</li><li><b>Prompt caching</b>: como deixar o anexo no prefixo cacheado em conversas longas.</li><li><b>Chunking avançado</b>: como quebrar PDFs grandes na ingestão.</li></ul>'],
  ['O que este lab não ensina','<p>Como o modelo de visão funciona por dentro, OCR clássico a fundo, geração de imagens, áudio e vídeo, preços e limites de modelos específicos.</p>'],
  ['Propriedade a preservar','<p><b>Nenhum valor lido errado entra no sistema, e cada documento custa só os pixels de que a pergunta precisa.</b></p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto, conceitos e decisão.</li><li>Passos: blocos, fontes e preparo da imagem.</li><li>Passos: PDF e extração validada. Lab e cenários.</li><li>RAG multimodal, tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não usar visão: texto extraído (PDF digital, HTML, API de origem)','O dado já existe como texto: PDF gerado por sistema, nota com XML, tela que tem API.','PDF escaneado, gráfico, layout que carrega significado (colunas, carimbos, assinatura).','Barato e exato no que é texto × cego para tudo que é imagem.'],
   ['Imagem/PDF direto ao LLM','Entradas variadas (fotos, prints, faturas de vários formatos) e pergunta que depende do visual.','Volume alto de um formato fixo que um parser resolve; texto miúdo que nenhum recorte deixa legível.','Flexível × custo por pixel e erros de leitura que exigem validação.'],
   ['OCR dedicado + LLM no texto','Volume alto, documento escaneado padronizado, necessidade de posição de cada palavra.','Gráficos, fotos de cena, perguntas sobre o layout.','OCR barato e auditável × mais um componente e erros de OCR que o LLM não vê.'],
   ['Recortar/redimensionar antes','Sabe onde está a região útil (detector simples, layout fixo, área do print).','Não sabe o que a pergunta vai pedir; recorte cego corta o que importa.','Menos tokens e letra maior × lógica de preparo para manter e testar.'],
   ['Revisão humana para casos duvidosos','Erro custa dinheiro (reembolso, cadastro) e a validação detecta inconsistência.','Volume enorme com erro tolerável; não há quem revise.','Erro não entra no sistema × fila, prazo e custo de gente.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Leitura confiante e errada','<p><b>Como acontece.</b> Letra pequena na imagem processada, dígito borrado, coluna vizinha. O modelo devolve um número plausível, sem dizer que hesitou. <b>Impacto.</b> Reembolso errado. <b>Detecção.</b> Checagens cruzadas (soma, data, faixa), campo <code>legivel</code> no schema, amostra revisada por humano. <b>Recuperação.</b> Fila de revisão e reprocessamento com recorte maior.</p>'],
   ['Custo que escala com pixels','<p>Fotos de celular e prints em tela grande são enormes. Sem preparo, cada pedido paga a área inteira; em conversa, a imagem continua no contexto a cada turno. <b>Mitigação.</b> Recorte, lado máximo adequado à pergunta, só as páginas relevantes do PDF, prompt caching do prefixo com o anexo (lab “Prompt caching”). Meça com <code>count_tokens</code>.</p>'],
   ['URL que a API não alcança ou que muda','<p>Com fonte <code>url</code>, quem baixa é o provedor: URL de intranet ou expirada faz o pedido falhar. Se a URL devolver bytes diferentes num turno seguinte, o histórico deixa de ser o mesmo. Para conteúdo citado em vários turnos, a skill recomenda <code>file_id</code> ou base64 desde o primeiro pedido.</p>'],
   ['Dado pessoal em imagem','<p>Fotos e prints carregam mais do que a pergunta precisa (nome, documento, outras abas). Recorte também é minimização de dados. Não guarde a imagem mais tempo do que o processo exige.</p>'],
   ['Custo operacional','<p>Armazenar originais para auditoria, fila de revisão com prazo, métricas por tipo de entrada: taxa de revisão, taxa de erro em amostra, tokens por documento, tempo de ponta a ponta.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, escolha a abordagem e justifique.',itens:[
   ['Boletos em PDF gerados por sistema, 50 mil por dia, só linha digitável e valor','Texto extraído (sem visão)','O dado já é texto; visão só adicionaria custo e erro.'],
   ['Fotos de cupons de restaurantes variados para reembolso','Imagem ao LLM com recorte + validação + revisão','Formatos imprevisíveis; erro custa dinheiro, então o duvidoso vai para gente.'],
   ['Relatório trimestral em PDF com gráficos; pergunta sobre a tendência de uma série','Bloco document (texto + páginas)','O gráfico só existe como imagem; o texto ajuda nos rótulos.'],
   ['Contratos escaneados, 2 mil páginas, busca por cláusula','OCR/ingestão + RAG; imagem só da página recuperada','Mandar tudo como imagem em todo pedido é caro; recupere a página e então mostre a imagem.'],
   ['Print de painel em tela 4K, pergunta sobre um único número','Recortar o painel antes','A tela inteira é quase toda irrelevante; o recorte aumenta a letra e corta tokens.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Mais resolução sempre lê melhor','Acima do lado máximo o provedor reduz; o que ajuda é a informação ocupar mais pixels (recorte).'],
  ['Imagem simples custa menos','O custo depende da área processada, não do conteúdo.'],
  ['file_id deixa a imagem de graça nos turnos seguintes','Evita reenviar bytes; a imagem continua no contexto e nos tokens de cada pedido (cache ajuda).'],
  ['Schema garante dado certo','Garante formato. Um total lido errado continua sendo um número válido.'],
  ['PDF é texto','PDF digital tem camada de texto; escaneado é imagem dentro do PDF.']]}],

passosCfg:{},
passos:[
 {titulo:'Como o arquivo entra no pedido',intro:'Blocos de conteúdo e as três fontes. Formatos conferidos na skill claude-api (dez/2026).',passos:[
  {t:'Imagem em base64',d:'O arquivo vai dentro do JSON. <code>media_type</code> precisa corresponder ao formato real; a lista de formatos aceitos está na documentação de visão. A string base64 não pode ter quebras de linha.',code:'{"role": "user", "content": [\n  {"type": "image",\n   "source": {"type": "base64", "media_type": "image/png", "data": "iVBORw0..."}},\n  {"type": "text", "text": "Qual a data e o total deste cupom?"}\n]}',cfg:{fonte:0},foco:['prep','req'],caminho:['doc','prep','req','api']},
  {t:'Imagem por URL',d:'O corpo fica leve, mas quem baixa é a API: a URL precisa ser alcançável de fora e devolver os mesmos bytes enquanto a conversa durar.',code:'{"type": "image",\n "source": {"type": "url", "url": "https://arquivos.exemplo.test/cupom-123.png"}}',cfg:{fonte:1},foco:['orig','req'],caminho:['prep','orig','req','api']},
  {t:'URL interna',d:'Endereço de intranet ou bucket privado sem assinatura: o pedido falha antes de o modelo ver a imagem.',cfg:{fonte:1,urlOk:false},foco:['orig'],tipo:'fail'},
  {t:'Arquivo enviado uma vez',d:'Suba pela Files API e referencie o <code>file_id</code>. O tipo do bloco precisa casar com o tipo do arquivo (<code>image</code> para imagem, <code>document</code> para PDF/texto).',code:'curl -X POST https://api.anthropic.com/v1/files \\\n  -H "x-api-key: $ANTHROPIC_API_KEY" \\\n  -H "anthropic-version: 2026-10-21" \\\n  -F "file=@cupom-123.png"\n# resposta: {"id": "file_...", ...}\n\n{"type": "image", "source": {"type": "file", "file_id": "file_..."}}',cfg:{fonte:2},foco:['orig','req'],caminho:['prep','orig','req','api']},
  {t:'Conversa em vários turnos',d:'Cada pedido reenvia o histórico inteiro. Com base64, os bytes da imagem viajam em todo turno; com <code>file_id</code>, só a referência. Nos dois casos a imagem ocupa contexto e tokens a cada pedido.',cfg:{fonte:0,turnos:6},foco:['req','orig'],tipo:'mid'}]},
 {titulo:'Preparar a imagem: custo × resolução',intro:'Tokens crescem com a área; acima do lado máximo o provedor reduz. Números ilustrativos.',passos:[
  {t:'Foto inteira em 4000 px',d:'O modelo reduz para o lado máximo. Você pagou a banda de 4000 px e recebeu a leitura de 1600 px (ilustrativo), com o cupom ocupando uma faixa estreita.',cfg:{recorte:false,res:4000},foco:['prep','api'],caminho:['doc','prep','req','api'],tipo:'mid'},
  {t:'Diminuir a foto inteira',d:'Reduzir sem recortar baixa o custo e a letra junto: abaixo de ~8 px (ilustrativo) a leitura vira chute.',cfg:{recorte:false,res:800},foco:['ext'],tipo:'fail'},
  {t:'Recortar e limitar o lado',d:'Recorte a região útil e limite o lado maior. Mesma letra em mais pixels, menos área total.',code:PREP_JAVA,cfg:{},foco:['prep'],caminho:['doc','prep','req']},
  {t:'Medir em vez de adivinhar',d:'O endpoint de contagem recebe o mesmo corpo do pedido e devolve <code>input_tokens</code>. Use o mesmo id de modelo da chamada real.',code:'curl https://api.anthropic.com/v1/messages/count_tokens \\\n  -H "content-type: application/json" \\\n  -H "x-api-key: $ANTHROPIC_API_KEY" \\\n  -H "anthropic-version: 2026-10-21" \\\n  -d \'{"model": "...", "messages": [{"role": "user", "content": [\n        {"type": "image", "source": {"type": "file", "file_id": "file_..."}},\n        {"type": "text", "text": "Qual o total?"}]}]}\'',foco:['api']},
  {t:'Print de tela',d:'Telas largas têm letra pequena e muita área inútil. Recortar o painel é o que mais rende.',cfg:{tipo:3,recorte:true,res:1400},foco:['prep','ext'],caminho:['doc','prep','orig','req','api']}]},
 {titulo:'PDF: texto, páginas ou os dois',intro:'Três formas de mandar um PDF, cada uma com custo e cegueira diferentes.',passos:[
  {t:'Só o texto extraído',d:'Barato e exato em PDF digital. Perde gráficos e embaralha tabelas. Exemplo com PDFBox 3.x.',code:'try (PDDocument pdf = Loader.loadPDF(new File("fatura.pdf"))) {\n  String texto = new PDFTextStripper().getText(pdf);\n  // escaneado: texto vazio ou quase vazio\n}',cfg:{tipo:1,pdfModo:0},foco:['txt','req'],caminho:['doc','txt','req','api']},
  {t:'Escaneado como texto',d:'O PDF é uma foto por página: não há camada de texto. Detecte (texto vazio ou muito curto por página) e troque de modo.',cfg:{tipo:2,pdfModo:0},foco:['txt'],tipo:'fail'},
  {t:'Bloco document',d:'O provedor usa o texto e uma imagem de cada página: gráficos e layout entram. Custo por página = texto + imagem.',code:'{"type": "document",\n "source": {"type": "base64", "media_type": "application/pdf", "data": "JVBERi0..."}}\n// ou {"type": "file", "file_id": "file_..."}',cfg:{tipo:2,pdfModo:1},foco:['req','api'],caminho:['doc','prep','orig','req','api']},
  {t:'Páginas como imagem (render próprio)',d:'Você controla DPI e recorte e manda só as páginas relevantes. É o caminho quando precisa de coordenadas confiáveis: a skill avisa que páginas rasterizadas pelo provedor têm tamanho que você não controla.',code:'try (PDDocument pdf = Loader.loadPDF(new File("fatura.pdf"))) {\n  BufferedImage pag = new PDFRenderer(pdf).renderImageWithDPI(0, 150);\n  // recorte/redimensione como na foto\n}',cfg:{tipo:2,pdfModo:2,res:1600},foco:['prep'],caminho:['doc','prep','orig','req','api']},
  {t:'Tabela via texto',d:'Pergunta sobre uma célula: o texto extraído achata as colunas e o modelo pega o valor da coluna errada.',cfg:{tipo:1,pdfModo:0,pergunta:2},foco:['txt','ext'],tipo:'mid'}]},
 {titulo:'Perguntar bem e extrair com validação',intro:'Os erros típicos e como o código segura o que o modelo erra.',passos:[
  {t:'Contagem: liste, depois conte no código',d:'“Quantos itens?” erra em listas longas. Peça cada linha no JSON e conte com <code>itens.size()</code>.',code:'Transcreva cada item do cupom, um por linha do array "itens",\nna ordem em que aparecem. Não some nem conte: isso é feito depois.\nSe uma linha estiver ilegível, use "legivel": false.',cfg:{pergunta:1,lista:true},foco:['ext'],caminho:['api','ext','val']},
  {t:'Leitura espacial',d:'Para tabela ou gráfico, peça para transcrever a linha/série antes de responder. Para posição, peça coordenadas em pixels da imagem enviada (a skill desaconselha coordenadas normalizadas) e converta no seu código.',cfg:{pergunta:2,lista:true},foco:['ext']},
  {t:'Schema na resposta',d:'<code>output_config.format</code> com JSON Schema garante JSON parseável no formato pedido. Inclua um campo para o modelo dizer que não conseguiu ler.',code:'"output_config": {"format": {"type": "json_schema", "schema": {\n  "type": "object",\n  "properties": {\n    "data": {"type": "string", "format": "date"},\n    "estabelecimento": {"type": "string"},\n    "itens": {"type": "array", "items": {"type": "object",\n      "properties": {"descricao": {"type": "string"}, "valor": {"type": "string"}},\n      "required": ["descricao", "valor"], "additionalProperties": false}},\n    "total": {"type": "string"},\n    "legivel": {"type": "boolean"}},\n  "required": ["data", "estabelecimento", "itens", "total", "legivel"],\n  "additionalProperties": false}}}',foco:['ext']},
  {t:'Validação de negócio',d:'O schema não sabe que a soma tem que bater. Valores como string no JSON viram <code>BigDecimal</code> no Java; o que não passa vai para revisão.',code:VALID_JAVA,cfg:{tipo:3,recorte:false,res:2600},foco:['val','rev'],caminho:['ext','val','rev'],tipo:'mid'},
  {t:'Sem validação',d:'Mesma entrada, gravando direto: as leituras erradas viram registro.',cfg:{tipo:3,recorte:false,res:2600,valida:false},foco:['sis'],tipo:'fail'}]},
 {titulo:'RAG multimodal em linhas gerais',intro:'Quando há milhares de páginas, não dá para mandar tudo em todo pedido. O palco não simula esta parte.',passos:[
  {t:'Caminho 1: tudo vira texto na ingestão',d:'Extraia texto (ou OCR) e gere uma descrição textual de figuras e tabelas com um modelo de visão; indexe como no RAG de texto. Simples de operar; perde o que a descrição não capturou.',foco:['txt']},
  {t:'Caminho 2: indexar a página como imagem',d:'Um modelo de embedding multimodal coloca imagens de página e perguntas no mesmo espaço vetorial; a busca devolve páginas. Preserva layout e gráficos; exige esse tipo de modelo e índice maior.',foco:['doc']},
  {t:'Geração com a página recuperada',d:'Em qualquer caminho, recupere poucas páginas e envie a <b>imagem</b> (ou o bloco document) delas na hora de responder. A citação aponta página e documento.',foco:['req','api'],caminho:['doc','prep','req','api']},
  {t:'Avaliar',d:'Meça recuperação (a página certa veio?) separado de leitura (o valor lido está certo?). Os labs “RAG”, “Embeddings” e “Evals” cobrem as métricas.',foco:['val']}]}],

cenarios:[
 Q('Foto do cupom em 4000×3000, sem recorte. Dobrar a resolução enviada melhora a leitura do total?',['Sim, o dobro de pixels','Não: o modelo reduz ao lado máximo; só aumenta a banda','Sim, mas custa o dobro de tokens'],1,'Acima do lado máximo (ilustrativo 1600 px) a imagem é reduzida antes de virar tokens. A letra continua em ~9,6 px.',{titulo:'Mais pixels, mesma leitura',situacao:'Foto inteira, validação ligada.',skill:'resolucao',setup:{recorte:false,res:4000},rotulo:'foto crua',ate:P=>P.s.n>=2,tempo:10,resultado:P=>`${n0(calc(P.cfg).tok)} tokens por pedido; ${P.c.rev||0} na revisão, ${P.c.certos||0} gravados certos.`,erros:['Achar que o modelo “vê” a foto original.','Pagar upload de 4000 px por nada.']}),
 Q('Mesma foto, agora recortada no cupom e limitada a 1.400 px. O que acontece com tokens e leitura?',['Os dois pioram','Tokens caem e a letra fica legível','Tokens sobem e a letra melhora'],1,'O recorte tira a área inútil: a letra ocupa mais pixels e o total de pixels cai.',{titulo:'Recorte',situacao:'Detector de borda simples no backend.',skill:'resolucao',antes:{recorte:false,res:4000},setup:{},rotulo:'recorte + 1400 px',ate:P=>P.s.n>=2,tempo:10,resultado:P=>`${n0(calc(P.cfg).tok)} tokens por pedido; ${P.c.certos||0} gravados certos.`,erros:['Recortar sem guardar o original para auditoria.']}),
 Q('Fatura escaneada enviada como texto extraído. O que o modelo recebe?',['O texto da fatura','Texto vazio: o PDF é imagem por dentro','A imagem da página'],1,'Escaneado não tem camada de texto. Use o bloco document ou renderize as páginas.',{titulo:'Escaneado como texto',situacao:'Pipeline “barato” de PDF.',skill:'pdf',setup:{tipo:2,pdfModo:0},rotulo:'escaneado → texto',ate:P=>P.s.n>=2,tempo:10,resultado:P=>`${P.c.rev||0} documentos na revisão, ${P.c.certos||0} certos.`,erros:['Medir só em PDFs digitais e generalizar.']}),
 Q('PDF digital mandado como texto, pergunta sobre uma célula da tabela. Resultado?',['Certo: o texto é exato','Errado: as colunas se perdem na extração','Falha no pedido'],1,'O texto extraído achata o layout; o modelo pega o valor da coluna vizinha. O bloco document leva a imagem da página junto.',{titulo:'Tabela achatada',situacao:'Fatura com tabela de itens.',skill:'pdf',setup:{tipo:1,pdfModo:0,pergunta:2},rotulo:'tabela via texto',ate:P=>P.s.n>=2,tempo:10,resultado:P=>`${P.c.rev||0} na revisão; ${P.c.certos||0} certos.`,erros:['Achar que “texto exato” serve para qualquer pergunta.']}),
 Q('Cupom legível, pergunta “quantos itens?” sem pedir lista. O que esperar?',['Contagem certa: a imagem está legível','Contagem errada com frequência','O modelo recusa'],1,'Contar muitos itens de relance é um erro típico de visão. Peça a lista e conte no código.',{titulo:'Contar de relance',situacao:'Regra de até 20 itens.',skill:'erros',setup:{pergunta:1,lista:false},rotulo:'contagem direta',ate:P=>P.s.n>=2,tempo:10,resultado:P=>`${P.c.rev||0} contagens seguradas; ${P.c.certos||0} certas.`,erros:['Aumentar a resolução para resolver contagem.']}),
 Q('Print 2560×1600 sem recorte e sem validação. O que vai para o sistema?',['Nada: o modelo recusa imagem grande','Valores com dígitos trocados, gravados como se fossem certos','Só valores certos'],1,'Letra no limite vira leitura plausível e errada; sem validação, ninguém percebe.',{titulo:'Gravado errado',situacao:'Prints de um portal de parceiro.',skill:'validacao',setup:{tipo:3,recorte:false,res:2600,valida:false},rotulo:'sem validar',ate:P=>(P.c.errados||0)>=2,tempo:10,resultado:P=>`${P.c.errados||0} registros gravados errados.`,erros:['Confiar que JSON válido é dado certo.']}),
 Q('URL de intranet como fonte da imagem. O que acontece?',['Funciona: o backend alcança a URL','O pedido falha: quem baixa é a API','A API usa uma cópia em cache'],1,'Com fonte <code>url</code>, o provedor faz o download. Use <code>file_id</code> ou base64.',{titulo:'URL interna',situacao:'Storage interno sem acesso externo.',skill:'blocos',setup:{fonte:1,urlOk:false},rotulo:'URL interna',ate:P=>(P.c.falhas||0)>=2,tempo:10,resultado:P=>`${P.c.falhas||0} pedidos falharam.`,erros:['Testar com uma URL pública e publicar com a interna.']}),
 Q('Foto crua em base64, 8 turnos de conversa. Quanto viaja?',['Uma vez o arquivo','O arquivo (inflado pelo base64) em cada um dos 8 pedidos','Nada depois do primeiro'],1,'Cada pedido leva o histórico inteiro, incluindo o base64. <code>file_id</code> leva só a referência.',{titulo:'base64 que viaja 8 vezes',situacao:'Chat sobre o mesmo cupom.',skill:'blocos',setup:{fonte:0,turnos:8,recorte:false,res:4000},rotulo:'base64 × 8',ate:P=>P.s.n>=1,tempo:8,resultado:P=>`${mb(calc(P.cfg).mbConv)} enviados na conversa.`,erros:['Achar que o provedor “lembra” da imagem entre pedidos.']})],

skills:[
 {id:'blocos',nome:'Como o arquivo entra no pedido: blocos e fontes',curto:'Blocos',
  main:Q('Imagem guardada num storage interno, URL só acessível na rede da empresa. Mandar como fonte url funciona?',['Sim','Não: quem baixa a URL é a API','Só se for PNG'],1,'A API precisa alcançar a URL.',{setup:{fonte:1,urlOk:false},rotulo:'URL interna',ate:P=>P.s.n>=1,tempo:8,resultado:P=>`${P.c.falhas||0} pedido(s) falharam.`}),
  nar:Q('Onde ficam os bytes da imagem quando a fonte é base64?',['No storage do provedor','Dentro do corpo JSON de cada pedido','Num header'],1,'base64 é o arquivo codificado como texto no corpo.'),
  devil:Q('Então file_id deixa a imagem gratuita nos turnos seguintes, certo?',['Certo','Não: evita reenviar bytes, mas a imagem segue no contexto e nos tokens de cada pedido','Só no primeiro turno custa'],1,'O histórico inteiro é reprocessado a cada pedido; cache de prompt é o que reduz esse custo.'),
  explica:'Três fontes para o mesmo bloco: <code>base64</code> (autocontido, reenviado em todo pedido, ~33% maior que o binário), <code>url</code> (corpo leve, mas a API baixa: precisa ser alcançável e estável entre turnos) e <code>file</code> com <code>file_id</code> (upload uma vez pela Files API, referência leve depois). O tipo do bloco casa com o arquivo: <code>image</code> ou <code>document</code>. Ponha o bloco antes do texto da pergunta.',
  reteste:Q('Conversa de 6 turnos sobre o mesmo PDF. Qual fonte evita reenviar o arquivo?',['base64','file_id','Qualquer uma'],1,'Com base64, o arquivo vai em todo pedido.'),
  tarefa:{texto:'O cupom está num storage <b>interno</b> (a URL não pode ser exposta) e o funcionário faz <b>5 perguntas</b> sobre ele. Faça <b>3 documentos seguidos</b> serem gravados certos com <b>no máximo 1 MB</b> enviado por conversa.',setup:{fonte:1,urlOk:false,turnos:5},restricao:c=>!c.urlOk&&c.turnos>=5,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.dest==='certo'&&r.mbConv<=MBMAX)},dica:'Uma das fontes leva os bytes em todo turno; outra depende de a API alcançar o endereço.',ok:'Arquivo enviado uma vez e citado por file_id: nada de URL exposta e nenhum byte repetido.'}},
 {id:'resolucao',nome:'Tokens de imagem, resolução e recorte',curto:'Resolução',
  main:Q('Foto 4000×3000, sem recorte, lado máximo do modelo 1600 px (ilustrativo). A letra miúda tem 24 px no original. Quantos pixels ela tem na imagem processada?',['24 px','~9,6 px','~4 px'],1,'24 × 1600/4000 = 9,6 px.',{setup:{recorte:false,res:4000},rotulo:'foto crua',ate:P=>P.s.n>=1,tempo:8,resultado:P=>P.s.last?(P.s.last.letra!=null?'Letra em '+px(P.s.last.letra)+'.':'—'):'—'}),
  nar:Q('O custo em tokens de uma imagem depende principalmente de…',['Quanto texto tem nela','Da área processada (largura × altura)','Do formato do arquivo'],1,'Área, depois de qualquer redução feita pelo provedor.'),
  devil:Q('Então é só sempre mandar no menor tamanho possível, certo?',['Certo','Não: abaixo do necessário a letra fica ilegível e a leitura vira chute','Sim, o modelo amplia'],1,'Tamanho certo é o menor em que a informação ainda fica legível; recorte deixa esse tamanho menor.'),
  explica:'Tokens de imagem ∝ área processada (fórmula atual na documentação de visão; números do palco ilustrativos). Acima do lado máximo, o provedor reduz: pixels extras custam banda e nada mais. O que decide a leitura é quantos pixels a informação ocupa na imagem processada. Recortar a região útil aumenta esses pixels <i>e</i> reduz a área total. Confirme custo com <code>count_tokens</code> em amostras reais.',
  reteste:Q('Dois prints do mesmo tamanho: um quase vazio, outro cheio de texto. Qual custa mais tokens?',['O cheio','Custam igual','O vazio'],1,'Custo é por área.'),
  tarefa:{texto:'A foto do cupom chega com <b>4000×3000</b>. Faça <b>3 documentos seguidos</b> serem gravados certos com <b>no máximo 2.000 tokens</b> de anexo por pedido.',setup:{recorte:false,res:4000},restricao:c=>c.tipo===0&&c.pergunta===0,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.dest==='certo'&&r.tok<=TOKMAX)},dica:'Mexer só na resolução da imagem inteira troca um problema pelo outro.',ok:'Recorte + lado limitado: letra legível e menos tokens que a foto crua.'}},
 {id:'pdf',nome:'PDF: texto, imagem das páginas ou os dois',curto:'PDF',
  main:Q('Fatura escaneada, pipeline manda só o texto extraído. O que o modelo recebe?',['O conteúdo da fatura','Quase nada: não há camada de texto','A página como imagem'],1,'PDF escaneado é imagem dentro do PDF.',{setup:{tipo:2,pdfModo:0},rotulo:'escaneado → texto',ate:P=>P.s.n>=1,tempo:8,resultado:P=>P.s.last?P.s.last.mot+'.':'—'}),
  nar:Q('O bloco document de um PDF dá ao modelo…',['Só o texto','O texto e uma imagem de cada página','Só a primeira página'],1,'Por isso gráficos e layout entram, e o custo por página inclui a imagem.'),
  devil:Q('Então bloco document para tudo, sempre, certo?',['Certo','Não: em PDF digital com pergunta textual, só o texto é bem mais barato e igualmente exato','Sim, é o único jeito'],1,'Escolha pelo tipo de PDF e pela pergunta; detecte escaneado pelo texto vazio.'),
  explica:'Três modos: <b>só texto</b> (barato, exato em PDF digital, cego para gráficos e tabelas complexas, vazio em escaneado); <b>bloco document</b> (texto + imagem de cada página; o provedor rasteriza em tamanho que você não controla); <b>páginas como imagem</b> (você renderiza, recorta e escolhe as páginas; controla resolução e coordenadas). Mande só as páginas que a pergunta precisa.',
  reteste:Q('Pergunta sobre a tendência num gráfico de um PDF digital. Qual modo?',['Só texto','Document ou páginas como imagem','Tanto faz'],1,'O gráfico só existe como imagem.'),
  tarefa:{texto:'Faturas <b>escaneadas</b>, pergunta sobre data e total. Faça <b>3 documentos seguidos</b> serem gravados certos.',setup:{tipo:2,pdfModo:0},restricao:c=>c.tipo===2&&c.pergunta===0,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.dest==='certo')},dica:'O problema não é o modelo; é o que chega até ele.',ok:'O modelo passou a ver a página, não um texto vazio.'}},
 {id:'erros',nome:'Erros típicos: texto pequeno, contagem e leitura espacial',curto:'Erros típicos',
  main:Q('Cupom legível, 22 itens. Pergunta “quantos itens?”, resposta só com o número. O risco?',['Nenhum','Contagem errada com frequência','O modelo recusa'],1,'Contagem de muitos itens é erro típico.',{setup:{pergunta:1,lista:false},rotulo:'contagem direta',ate:P=>P.s.n>=1,tempo:8,resultado:P=>P.s.last?P.s.last.mot+'.':'—'}),
  nar:Q('Qual mitigação ataca a contagem?',['Aumentar a resolução','Pedir cada item numa lista e contar no código','Repetir a pergunta'],1,'Transcrever é tarefa de leitura; contar fica com o código.'),
  devil:Q('Com a lista, o problema de contagem está resolvido para sempre, certo?',['Certo','Não: a lista pode pular ou duplicar linha; cruze com o total e valide','Só falta a resolução'],1,'Lista transforma erro invisível em erro checável (soma ≠ total).'),
  explica:'Erros típicos: <b>texto pequeno</b> (resolva com pixels na região: recorte), <b>contagem</b> (peça a lista, conte no código), <b>leitura espacial</b> em tabela e gráfico (transcreva a linha/série antes de responder; para posição, peça coordenadas em pixels da imagem enviada). Em todos, o objetivo é trocar uma resposta única não verificável por dados intermediários que o código confere.',
  reteste:Q('Pergunta: “qual o valor unitário do 5º item?” numa tabela densa. Melhor prompt?',['Responda só o valor','Transcreva a tabela linha a linha e então responda','Descreva a imagem'],1,'Transcrever fixa linhas e colunas antes da resposta.'),
  tarefa:{texto:'A regra de reembolso depende do <b>número de itens</b>. Faça <b>3 contagens seguidas</b> serem gravadas certas, sem tirar a pergunta de contagem.',setup:{pergunta:1,lista:false},restricao:c=>c.pergunta===1,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.dest==='certo')},dica:'A imagem já está legível; o problema é o que você pede ao modelo.',ok:'O modelo transcreve, o código conta: contagem verificável.'}},
 {id:'validacao',nome:'Extração estruturada com validação e revisão',curto:'Validação',
  main:Q('Print com letra no limite, extração com schema, sem validação de negócio. O que vai para o sistema?',['Nada inválido: o schema garante','Valores plausíveis e errados','Erro de parse'],1,'Schema garante formato, não leitura.',{setup:{tipo:3,recorte:false,res:2600,valida:false},rotulo:'sem validar',ate:P=>P.s.n>=1,tempo:8,resultado:P=>`${P.c.errados||0} gravado(s) errado(s).`}),
  nar:Q('Qual checagem pega um total lido com um dígito trocado?',['O JSON Schema','Soma dos itens ≠ total','O tamanho da string'],1,'Campos redundantes permitem conferência cruzada.'),
  devil:Q('Com validação, posso gravar tudo que passa sem nunca auditar, certo?',['Certo','Não: erros consistentes passam (item e total lidos errados juntos); revise uma amostra','Sim, a soma é infalível'],1,'Na simulação a checagem pega tudo; na vida real, parte. Amostragem mede o que escapa.'),
  explica:'Peça JSON com schema (<code>output_config.format</code>) incluindo um campo como <code>legivel</code>. No código, valide regras de negócio: soma = total, data plausível, faixa de valor. Falhou → fila de revisão humana com a imagem original, não gravação. Meça taxa de revisão e, numa amostra, a taxa de erro que passou pela validação.',
  reteste:Q('A fila de revisão está enorme. Primeiro passo?',['Desligar a validação','Ver os motivos de reprovação por tipo de entrada e corrigir a causa (recorte, modo do PDF, prompt)','Contratar mais revisores'],1,'A fila é sintoma; a causa costuma ser preparo ou pergunta.'),
  tarefa:{texto:'Os prints vêm de um portal de parceiro <b>em tela cheia</b> e você <b>não pode recortar nem reduzir</b> (contrato de auditoria). Faça <b>4 documentos seguidos</b> sem nenhum registro errado no sistema e sem pedido falho.',setup:{tipo:3,recorte:false,res:2600,valida:false},restricao:c=>c.tipo===3&&!c.recorte&&c.res>=2600,
   check:(P,b)=>{const h=ult(P,b,4);return !!h&&h.every(r=>r.dest==='certo'||r.dest==='rev')},dica:'Se não dá para melhorar a leitura, decida o que acontece quando ela falha.',ok:'Leitura duvidosa vai para revisão; o sistema só recebe o que passou na checagem.'}}],

diagnostico:[
 Q('Com fonte url, quem baixa a imagem?',['O seu backend','A API do provedor','O navegador do usuário','Não sei'],1,'',{skill:'blocos'}),
 Q('Mandar 4000 px quando o modelo processa no máximo 1600 px (ilustrativo)…',['Lê melhor','Custa banda e não melhora a leitura','É recusado sempre','Não sei'],1,'',{skill:'resolucao'}),
 Q('PDF escaneado enviado como texto extraído chega como…',['Texto completo','Texto vazio ou quase','Imagem','Não sei'],1,'',{skill:'pdf'}),
 Q('Melhor forma de obter a quantidade de itens de um cupom longo?',['Perguntar o número','Pedir a lista e contar no código','Aumentar a resolução','Não sei'],1,'',{skill:'erros'}),
 Q('O JSON Schema na resposta garante que…',['O total está certo','O JSON tem o formato pedido','A imagem foi lida','Não sei'],1,'',{skill:'validacao'})],

final:{pergunta:Q('Palco: print 2560×1600 sem recorte, URL interna, 4 turnos, pergunta sobre célula de tabela sem transcrição e sem validação. Por onde começar?',['Trocar de modelo','Corrigir cada etapa: fonte que a API alcance sem reenvio, recorte, transcrição antes da resposta e validação','Aumentar a resolução'],1,'São problemas de transporte, de pixels, de pergunta e de garantia: cada um tem sua correção.',{setup:{tipo:3,recorte:false,res:2600,fonte:1,urlOk:false,turnos:4,pergunta:2,lista:false,valida:false},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Mantendo <b>print de tela, URL interna, 4 turnos e a pergunta sobre a célula da tabela</b>: faça <b>4 documentos seguidos</b> serem gravados certos <b>e validados</b>, com no máximo <b>6.000 tokens de anexo</b> e <b>1 MB</b> enviado por conversa.',setup:{tipo:3,recorte:false,res:2600,fonte:1,urlOk:false,turnos:4,pergunta:2,lista:false,valida:false},restricao:c=>c.tipo===3&&!c.urlOk&&c.turnos>=4&&c.pergunta===2,
  check:(P,b)=>{const h=ult(P,b,4);return !!h&&h.every(r=>r.dest==='certo'&&r.verif&&r.tokConv<=CONVMAX&&r.mbConv<=MBMAX)},dica:'Siga o token: Origem, Preparo, pergunta, Validação.',ok:'Arquivo enviado uma vez, região útil legível e barata, tabela transcrita antes da resposta e checagem antes de gravar.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Escolha antes de abrir.',itens:[
  {q:'Case 1 · Custo de visão triplicou após trocar o celular padrão',partes:[['Cenário.','Os funcionários receberam celulares com câmera maior; a conta de tokens subiu e a taxa de acerto não mudou.'],['Diagnóstico.','O backend manda a foto original; o provedor reduz, mas a área até o limite cresceu e o upload ficou pesado.'],['Correção.','Recorte da região útil e lado máximo definido por teste de legibilidade; <code>count_tokens</code> em amostras por tipo de entrada.','mid']]},
  {q:'Case 2 · “Funciona com a fatura de teste”',partes:[['Cenário.','Pipeline só com texto extraído passou em todos os testes; em produção, metade das faturas vai para revisão.'],['Diagnóstico.','Os PDFs de teste eram digitais; os de produção, muitos escaneados.'],['Correção.','Detectar texto vazio por página e trocar para bloco document ou render próprio; incluir escaneados no conjunto de teste.','mid']]},
  {q:'Case 3 · Reembolso pago com total errado',partes:[['Cenário.','Total de 1.380 lido como 1.880; JSON válido, gravado direto.'],['Correção.','Schema com itens e total, checagem soma = total, campo <code>legivel</code> e revisão para o que não fecha; amostra semanal revisada por humano.','mid']]},
  {q:'Case 4 · Pedidos falhando só em produção',partes:[['Cenário.','Em dev, as imagens vinham de um bucket público; em produção, do storage interno por URL.'],['Correção.','Upload pela Files API e <code>file_id</code>, ou base64 para pedidos de turno único.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Mandar o original “para garantir”','Paga banda e tokens até o limite do modelo sem ganhar leitura.'],
  ['Reduzir a imagem inteira para economizar','A letra encolhe junto; recorte primeiro.'],
  ['Base64 em conversa longa','Os bytes viajam em todo pedido.'],
  ['PDF só como texto por padrão','Escaneados e gráficos somem em silêncio.'],
  ['Perguntar só o número','Contagem e leitura espacial erram sem deixar rastro checável.'],
  ['Schema como garantia de verdade','Formato certo, valor errado.'],
  ['Guardar imagens para sempre','Dado pessoal acumulado; defina retenção.']]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['Bloco image / document','Item do array <code>content</code> que carrega imagem ou documento (PDF, texto).'],
  ['source','Origem dos bytes: <code>base64</code>, <code>url</code> ou <code>file</code> (file_id).'],
  ['Files API','Endpoint para subir um arquivo uma vez e referenciá-lo por <code>file_id</code>.'],
  ['Lado máximo','Tamanho acima do qual o provedor reduz a imagem; depende do modelo.'],
  ['count_tokens','Endpoint que conta os tokens de entrada de um pedido sem executá-lo.'],
  ['Camada de texto','Texto embutido num PDF digital; ausente em escaneados.'],
  ['RAG multimodal','Recuperação sobre páginas/imagens (por texto derivado ou embeddings multimodais) e geração com a imagem recuperada.']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Contexto e prompt (Prompt e context engineering) · Tokens (Tokenização e custo) · Saída estruturada'],['Dependentes','Blocos image/document · Fontes base64/URL/file_id · Tokens de imagem e lado máximo · Recorte e redimensionamento · Modos de PDF'],['Avançados','Erros típicos de visão e mitigação · Extração validada com revisão · RAG multimodal · Cache do anexo em conversas']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Prompt caching”: manter o anexo no prefixo cacheado','Lab “RAG” e “Chunking avançado”: ingestão de PDFs grandes','Lab “Evals”: medir leitura por tipo de entrada','Lab “Guardrails”: dados pessoais em imagens']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://platform.claude.com/docs/en/build-with-claude/vision">Anthropic · Vision</a>','<a href="https://platform.claude.com/docs/en/build-with-claude/pdf-support">Anthropic · PDF support</a>','<a href="https://platform.claude.com/docs/en/build-with-claude/files">Anthropic · Files API</a>','<a href="https://platform.claude.com/docs/en/build-with-claude/vision-coordinates.md">Anthropic · Vision coordinates</a>','<a href="https://pdfbox.apache.org/">Apache PDFBox</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/javax/imageio/ImageIO.html">JDK · javax.imageio.ImageIO</a>']}]
};
})();
