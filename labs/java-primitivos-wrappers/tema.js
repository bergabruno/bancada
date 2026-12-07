/* Tema: tipos primitivos, wrappers e autoboxing — faixas, promoção numérica, casts com perda, overflow, IEEE 754 (NaN, -0.0),
   autoboxing escondido (ternário, Map.get), cache de Integer e ==, custo de boxing, char como unidade UTF-16. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: a balança do Armazém Sabiá (fictício). Cada ciclo do palco é uma pesagem que chega como Pesagem(Integer lote, double kg):
   1) romaneio: a pesagem é do mesmo lote que a anterior? (p.lote() == loteAnterior  ×  Objects.equals)
   2) validação: descarta leitura inválida (kg == Double.NaN  ×  Double.isNaN(kg))
   3) conversão kg → gramas: (int) kg * 1000  ×  (int) (kg * 1000)  ×  Math.toIntExact(Math.round(kg * 1000))
   4) tara do lote, num Map<Integer, Integer>: ternário com int e Integer (NPE)  ×  Integer.valueOf  ×  getOrDefault
   5) soma no acumulado do ano, em gramas, que começa em 2.140.000.000 g: int, Math.addExact, float, Long ou long.
 Propriedade a preservar: o acumulado do ano bate com a soma exata ao grama, nenhuma pesagem é perdida ou inventada,
 e pesagens seguidas do mesmo lote vão para o mesmo romaneio.
 Tudo é determinístico: 12 pesagens fixas que se repetem (1 leitura NaN e 1 lote sem tara cadastrada por ciclo).
 Aritmética conferida contra o OpenJDK 21: int com (a+b)|0, float com Math.fround, (int) de double com Math.trunc.
 Trocar o tipo do acumulador recomeça a soma do ano (simula reprocessar o ano com o código novo). */
const START=2140000000,IMAX=2147483647,IMIN=-2147483648;
const PES=[{g:1250005,l:0},{g:1024013,l:0},{g:980115,l:1},{g:null,l:1},{g:1105070,l:1},{g:1320450,l:2},
 {g:1024081,l:3},{g:1415900,l:3},{g:1188333,l:3},{g:1502600,l:4},{g:1050750,l:4},{g:1024149,l:0}];
const LOTES=[[12,27,33,41,58],[1203,2710,3305,4120,5807]];
const TARAS=[18000,22500,null,20000,19250];
const ACUM=['int','int + Math.addExact','float','Long (wrapper)','long'];
const CONV=['(int) kg * 1000','(int) (kg * 1000)','Math.round(kg * 1000)'];
const TARA=['ternário int/Integer','Integer.valueOf no ternário','getOrDefault(lote, 0)'];
const fmt=n=>(n<0?'-':'')+Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const kgTxt=g=>g===null?'NaN':(g/1000).toFixed(3).replace('.',',')+' kg';
function emCache(c,v){return (v>=-128&&v<=127)||(c.cache&&v<=20000)}
function converte(c,kg){if(isNaN(kg))return 0;return c.conv===0?Math.trunc(kg)*1000:c.conv===1?Math.trunc(kg*1000):Math.round(kg*1000)}

function pesa(c,s){
 const i=s.k%12,p=PES[i];s.k++;
 const r={i,lote:LOTES[c.lotes][p.l],nan:p.g===null,box:false};
 if(s.tipo!==c.acum){s.tipo=c.acum;s.total=START;s.ref=START;r.reproc=true}
 /* 1) romaneio */
 const ant=s.ant;s.ant=r.lote;const esperado=ant===r.lote;
 r.mesmo=c.cmp===1?esperado:(esperado&&emCache(c,r.lote));r.grpOk=r.mesmo===esperado;r.cache=emCache(c,r.lote);
 /* 2) validação */
 if(r.nan&&c.valida===1){r.desc=true}
 else{
  /* 3) conversão */
  r.gramas=converte(c,r.nan?NaN:p.g/1000);r.gOk=r.nan||r.gramas===p.g;r.perdeu=r.nan?0:p.g-r.gramas;
  /* 4) tara */
  const t=TARAS[p.l];r.semTara=t===null;
  if(!r.nan)s.ref+=p.g-(t||0);
  if(t===null&&c.tara===0)r.npe=true;
  else{
   r.tara=t||0;const liq=r.gramas-r.tara;r.liq=liq;
   /* 5) acumulador */
   if(c.acum===0)s.total=(s.total+liq)|0;
   else if(c.acum===1){const v=s.total+liq;if(v>IMAX||v<IMIN)r.arith=true;else s.total=v}
   else if(c.acum===2)s.total=Math.fround(s.total+Math.fround(liq));
   else{s.total+=liq;if(c.acum===3){r.box=true;s.boxes++}}
  }
  r.fant=r.nan;
 }
 r.totOk=s.total===s.ref;
 r.certa=r.grpOk&&r.totOk&&(r.nan?!!r.desc:(r.gOk&&!r.npe&&!r.arith));
 const q=s.seq;
 q.ok=r.certa?q.ok+1:0;
 q.conv=(r.desc||r.gOk)?q.conv+1:0;
 q.acum=(r.totOk&&!r.arith)?q.acum+1:0;
 q.semFant=r.fant?0:q.semFant+1;
 q.semNpe=r.npe?0:q.semNpe+1;
 q.grp=r.grpOk?q.grp+1:0;
 q.semBox=r.box?0:q.semBox+1;
 if(r.nan&&r.desc)s.nanDesc++;
 if(r.semTara&&!r.npe)s.semTaraOk++;
 s.last=r;return r}

function ciclo(P){const S=P.s,r=pesa(P.cfg,S);
 const fim=()=>{if(P.s!==S)return;
  if(r.certa)P.count('ok');
  if(r.npe||r.arith)P.count('exc');
  if(r.fant)P.count('fant');
  if(!r.grpOk)P.count('grp');
  if(r.box)P.count('box');
  P.set('erro',Math.abs(S.total-S.ref));
  P.win('pes',r.certa?'ok':(r.npe||r.arith||r.fant||!r.totOk)?'fail':'mid');
  P.log(r.npe?'NullPointerException':r.arith?'ArithmeticException':r.fant?'NaN-virou-peso':r.desc?'NaN-descartado':r.certa?'ok':'errado',
   {lote:r.lote,gramas:r.gramas,total:S.total,exato:S.ref})};
 /* romaneio (ramo paralelo) */
 if(r.cache)P.send('cache','lote','ok');
 P.send('bal','lote','ok',()=>P.send('lote','cmp','ok',()=>P.send('cmp','grupos',r.grpOk?'ok':'fail',()=>{if(!r.grpOk)P.flash('grupos','alert')})));
 /* pesagem */
 P.send('bal','valida',r.nan?'mid':'ok',()=>{
  if(r.desc){P.flash('valida','mid');P.send('valida','conv','blocked');fim();return}
  P.send('valida','conv',r.nan?'fail':'ok',()=>{
   P.send('conv','tara',r.gOk&&!r.nan?'ok':'fail',()=>{
    if(r.npe){P.flash('tara','alert');fim();return}
    P.send('tara','acum',(r.totOk&&!r.arith)?'ok':'fail',()=>{
     if(r.arith)P.flash('acum','alert');
     if(r.box)P.send('acum','heap','mid');
     fim()})})})})}

const palco={
 nodes:[
  {id:'bal',label:'Balança',x:.1,y:.16},{id:'valida',label:'Validação',x:.36,y:.16},{id:'conv',label:'Conversão',x:.62,y:.16},{id:'acum',label:'Acumulador',x:.88,y:.16},
  {id:'lote',label:'Lote',x:.1,y:.5},{id:'cmp',label:'Compara',x:.36,y:.5},{id:'tara',label:'Tara',x:.62,y:.5},{id:'heap',label:'Heap',x:.88,y:.5},
  {id:'cache',label:'Cache',x:.1,y:.84},{id:'grupos',label:'Romaneio',x:.36,y:.84}],
 edges:[{from:'bal',to:'valida'},{from:'valida',to:'conv'},{from:'conv',to:'tara'},{from:'tara',to:'acum'},
  {from:'acum',to:'heap',dash:true,show:c=>c.acum===3},
  {from:'bal',to:'lote'},{from:'cache',to:'lote',dash:true},{from:'lote',to:'cmp'},{from:'cmp',to:'grupos'}],
 defaults:{acum:4,conv:2,valida:1,tara:2,cmp:1,lotes:1,cache:false},
 controls:[
  {type:'range',key:'acum',label:'Acumulador do ano',min:0,max:4,fmt:v=>ACUM[v]},
  {type:'range',key:'conv',label:'kg (double) → gramas (int)',min:0,max:2,fmt:v=>CONV[v]},
  {type:'range',key:'tara',label:'Busca da tara',min:0,max:2,fmt:v=>TARA[v]},
  {type:'range',key:'lotes',label:'Números de lote',min:0,max:1,fmt:v=>v?'1203 a 5807':'12 a 58'},
  {type:'toggle',key:'valida',label:'Leitura inválida',onTxt:'Double.isNaN(kg)',offTxt:'kg == Double.NaN'},
  {type:'toggle',key:'cmp',label:'Comparar lote',onTxt:'Objects.equals',offTxt:'== entre Integer'},
  {type:'toggle',key:'cache',label:'-XX:AutoBoxCacheMax=20000',onTxt:'ligado',offTxt:'desligado'}],
 presets:[
  {label:'Código revisado',cfg:{}},
  {label:'int estoura',cfg:{acum:0}},
  {label:'Cast truncando',cfg:{conv:1}},
  {label:'NaN vira peso',cfg:{valida:0}},
  {label:'Ternário com null',cfg:{tara:0}},
  {label:'== entre Integer',cfg:{cmp:0}},
  {label:'Long no laço',cfg:{acum:3}}],
 counters:[
  {key:'ok',label:'Pesagens certas'},
  {key:'erro',label:'Erro no total',get:P=>fmt(P.c.erro||0)+' g',tone:'fail'},
  {key:'exc',label:'Exceções',tone:'fail'},
  {key:'fant',label:'NaN como peso',tone:'fail'},
  {key:'grp',label:'Romaneio errado',tone:'fail'},
  {key:'box',label:'Long criados',tone:'mid'}],
 windows:[{key:'pes',label:'Últimas pesagens',size:12}],
 legend:[['ok','valor exato / decisão certa'],['mid','leitura NaN, lote sem tara ou objeto Long criado'],['fail','valor errado, exceção ou romaneio trocado'],['mute','leitura descartada']],
 configNome:'Pesagem.java (simulação)',
 init(P){return {k:0,tipo:P.cfg.acum,total:START,ref:START,ant:null,boxes:0,nanDesc:0,semTaraOk:0,last:null,
  seq:{ok:0,conv:0,acum:0,semFant:0,semNpe:0,grp:0,semBox:0}}},
 tick(P){P.every('p',1,()=>ciclo(P))},
 paint(P){const c=P.cfg,s=P.s,r=s.last;
  P.node('bal',{st:r&&r.nan?'mid':'on',sub:r?kgTxt(PES[r.i].g):'aguardando'});
  P.node('valida',{st:c.valida?(r&&r.desc?'mid':'on'):(r&&r.fant?'alert':'mid'),sub:c.valida?(r&&r.desc?'NaN barrado':'isNaN(kg)'):(r&&r.fant?'NaN passou':'== NaN')});
  P.node('conv',{st:!r||r.desc?'on':r.gOk&&!r.nan?'on':'alert',sub:!r||r.desc?['(int) kg','(int)(kg*1000)','Math.round'][c.conv]:r.nan?'NaN → 0 g':r.gOk?fmt(r.gramas)+' g':'perdeu '+fmt(r.perdeu)+' g'});
  P.node('tara',{st:r&&r.npe?'alert':r&&r.semTara?'mid':'on',sub:r&&r.npe?'NPE':r&&r.semTara&&!r.desc?'sem tara: 0':r&&r.tara!==undefined?fmt(r.tara)+' g':'por lote'});
  const bad=s.total!==s.ref;
  P.node('acum',{st:r&&r.arith?'alert':bad?'alert':'on',sub:(c.acum===2?'≈ ':'')+fmt(s.total)});
  P.node('heap',{st:c.acum===3?'mid':'off',sub:c.acum===3?fmt(s.boxes)+' Long':'sem boxing'});
  P.node('lote',{st:'on',sub:r?'Integer '+r.lote:'Integer'});
  P.node('cache',{st:c.cache?'mid':'on',sub:c.cache?'-128 a 20000':'-128 a 127'});
  P.node('cmp',{st:c.cmp?'on':(r&&!r.grpOk?'alert':'mid'),sub:c.cmp?'Objects.equals':'=='});
  P.node('grupos',{st:r&&!r.grpOk?'alert':'on',sub:r?(r.mesmo?'mesmo':'novo romaneio'):'—'})},
 configText(c){const L=[];
  const decl=['static int total = 2_140_000_000;          // acumulado do ano, em gramas',
   'static int total = 2_140_000_000;          // acumulado do ano, em gramas',
   'static float total = 2_140_000_000f;       // acumulado do ano, em gramas',
   'static Long total = 2_140_000_000L;        // wrapper: cada += cria um Long',
   'static long total = 2_140_000_000L;        // acumulado do ano, em gramas'][c.acum];
  L.push('// Pesagem.java (JDK 21) · Armazém Sabiá, fictício','record Pesagem(Integer lote, double kg) {}','static final int SEM_TARA = 0;',
   'static final Map<Integer, Integer> taras = ...;  // gramas; lote '+LOTES[c.lotes][2]+' sem cadastro',decl,'static Integer loteAnterior;','',
   'static void registra(Pesagem p, boolean balancaZerada) {  // balancaZerada: false no palco',
   c.cmp?'    boolean mesmo = Objects.equals(p.lote(), loteAnterior);':'    boolean mesmo = p.lote() == loteAnterior;    // compara referências',
   '    loteAnterior = p.lote();',
   c.valida?'    if (Double.isNaN(p.kg())) return;              // leitura inválida':'    if (p.kg() == Double.NaN) return;            // nunca é true',
   ['    int gramas = (int) p.kg() * 1000;            // o cast vem antes da conta',
    '    int gramas = (int) (p.kg() * 1000);          // trunca: 1024.013 → 1024012',
    '    int gramas = Math.toIntExact(Math.round(p.kg() * 1000));'][c.conv]);
  if(c.tara===0)L.push('    Integer tara = balancaZerada ? SEM_TARA : taras.get(p.lote());  // int e Integer: vira int','    int liquido = gramas - (tara == null ? 0 : tara);');
  else if(c.tara===1)L.push('    Integer tara = balancaZerada ? Integer.valueOf(SEM_TARA) : taras.get(p.lote());','    int liquido = gramas - (tara == null ? 0 : tara);');
  else L.push('    int tara = balancaZerada ? SEM_TARA : taras.getOrDefault(p.lote(), SEM_TARA);','    int liquido = gramas - tara;');
  L.push(c.acum===1?'    total = Math.addExact(total, liquido);':c.acum===3?'    total += liquido;   // total = Long.valueOf(total.longValue() + liquido)':'    total += liquido;','}');
  L.push('$ java '+(c.cache?'-XX:AutoBoxCacheMax=20000 ':'')+'Pesagem   # lotes de '+(c.lotes?'1203 a 5807':'12 a 58'));
  const m=[];
  if(c.tara===0)m.push('Exception in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null');
  if(c.acum===1)m.push('Exception in thread "main" java.lang.ArithmeticException: integer overflow   (a partir da 8ª pesagem)');
  if(m.length)L.push(m.join('\n'));
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,r=s.last,t=[];
  if(!r)return 'Aguardando a primeira pesagem. O acumulado do ano começa em <b>2.140.000.000 g</b>, a 7,5 t do limite do <code>int</code>.';
  if(r.reproc)t.push('Tipo do acumulador trocado: a soma do ano recomeçou (simula reprocessar com o código novo).');
  t.push(`Pesagem do lote <b>${r.lote}</b>: ${kgTxt(PES[r.i].g)}.`);
  if(r.desc)t.push('Leitura <b>NaN</b> descartada por <code>Double.isNaN</code>.');
  else if(r.fant)t.push('<b>NaN passou</b>: <code>kg == Double.NaN</code> é sempre false; <code>(int) NaN</code> vale 0 e a tara entrou como peso negativo.');
  else if(!r.gOk)t.push(`A conversão perdeu <b>${fmt(r.perdeu)} g</b>: o cast para int trunca${c.conv===0?' e, sem parênteses, acontece antes da multiplicação':''}.`);
  if(r.npe)t.push('<b>NullPointerException</b> no ternário: com <code>int</code> e <code>Integer</code>, o resultado é <code>int</code> e o null de <code>Map.get</code> é desembrulhado. A pesagem se perdeu.');
  if(r.arith)t.push('<b>ArithmeticException</b>: <code>Math.addExact</code> recusou passar de 2.147.483.647. Falhou alto, sem corromper o total, mas a pesagem não entrou.');
  if(s.total!==s.ref)t.push(`Acumulado <b>${fmt(s.total)}</b> × exato ${fmt(s.ref)}: erro de <b>${fmt(Math.abs(s.total-s.ref))} g</b>.`+(c.acum===0&&s.total<0?' O int deu a volta e ficou negativo, sem nenhum aviso.':c.acum===2?' O float tem só 24 bits de mantissa: perto de 2 bilhões, o passo entre valores vizinhos é 128 ou 256.':''));
  else t.push(`Acumulado exato: <b>${fmt(s.total)} g</b>.`);
  if(!r.grpOk)t.push(`Lote ${r.lote} igual ao anterior, mas <code>==</code> comparou dois objetos Integer diferentes (fora do cache): romaneio novo por engano.`);
  if(c.acum===3)t.push(`<b>${fmt(s.boxes)}</b> objetos Long criados só para somar.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const PRIM=[
 ['<code>byte</code>','8 bits, com sinal','-128 a 127','0','<code>Byte</code>'],
 ['<code>short</code>','16 bits, com sinal','-32.768 a 32.767','0','<code>Short</code>'],
 ['<code>int</code>','32 bits, com sinal','-2.147.483.648 a 2.147.483.647 (-2³¹ a 2³¹-1)','0','<code>Integer</code>'],
 ['<code>long</code>','64 bits, com sinal','-2⁶³ a 2⁶³-1 (cerca de ±9,22 × 10¹⁸)','0L','<code>Long</code>'],
 ['<code>float</code>','32 bits, IEEE 754 binary32','até cerca de ±3,4 × 10³⁸; 24 bits de mantissa (6 a 9 dígitos decimais)','0.0f','<code>Float</code>'],
 ['<code>double</code>','64 bits, IEEE 754 binary64','até cerca de ±1,8 × 10³⁰⁸; 53 bits de mantissa (15 a 17 dígitos)','0.0d','<code>Double</code>'],
 ['<code>char</code>','16 bits, sem sinal','0 a 65.535 (\'\\u0000\' a \'\\uffff\'): uma unidade UTF-16','\'\\u0000\'','<code>Character</code>'],
 ['<code>boolean</code>','tamanho não definido pela especificação','true / false (não é número; não converte para int)','<code>false</code>','<code>Boolean</code>']];

window.TEMA={
id:'java-primitivos-wrappers',titulo:'Tipos primitivos, wrappers e autoboxing',curto:'Primitivos e wrappers',alvo:4,
premissa:'Nível assumido: dev que já programa em Java e quer o porquê. Pré-requisito: lab “Stack, heap e referências” (primitivo × referência, == × equals). Comportamentos e mensagens conferidos com OpenJDK 21 (dez/2026). A balança, o armazém e os números de lote são fictícios; o palco simula 12 pesagens fixas que se repetem.',
palco,
inicio:{titulo:'O número que você guardou não é o número que você tem',
 lead:'Java tem 8 tipos primitivos com tamanho fixo e regras exatas de conversão, e um wrapper para cada um. Quase todos os bugs numéricos de produção vêm de três lugares: conversões que perdem informação sem avisar, aritmética de ponto flutuante tratada como decimal, e boxing que o compilador insere onde você não vê. Aqui você opera a balança de um armazém fictício e vê cada um deles corromper um total.',
 pontos:[['Faixas e conversões','int dá a volta depois de 2.147.483.647 sem exceção. Cast de double para int trunca em direção a zero. Até conversões “de alargamento” (long → float, int → float) podem perder dígitos.'],
  ['IEEE 754','0.1 + 0.2 não é 0.3, NaN não é igual a nada (nem a ele mesmo) e existe -0.0. Ponto flutuante é binário e aproximado por definição.'],
  ['Autoboxing escondido','<code>Integer x = 5</code> vira <code>Integer.valueOf(5)</code>; usar um Integer como número vira <code>intValue()</code>. Um null nesse caminho é NullPointerException, inclusive dentro de um ternário.'],
  ['Cache e ==','Integer.valueOf reaproveita objetos de -128 a 127. Por isso <code>==</code> entre Integer passa no teste com números pequenos e falha em produção.'],
  ['Custo','Cada boxing fora do cache é um objeto no heap. Num laço quente, isso é alocação e GC à toa; arrays e streams de primitivos (IntStream, LongStream) evitam.']]},
labIntro:'Mexa nos controles. O Pesagem.java ao lado muda junto. O contador “Erro no total” compara o acumulado com a soma exata ao grama. Ao trocar o tipo do acumulador, a soma do ano recomeça.',

context:[
 {titulo:'O acumulado em int',cfg:{acum:0},texto:'O acumulado do ano começa em 2.140.000.000 g, guardado em int. Por volta da 8ª pesagem a soma passa de 2.147.483.647: o int dá a volta e fica negativo. Nenhuma exceção, nenhum log.',olhe:'Acumulador vermelho com valor negativo e “Erro no total” saltando para cerca de 4,3 bilhões de gramas.',foco:['acum']},
 {titulo:'Falhar alto com Math.addExact',cfg:{acum:1},texto:'Math.addExact faz a mesma soma, mas lança ArithmeticException em vez de dar a volta. O total não é corrompido; a pesagem é recusada. É detecção, não correção: o tipo continua pequeno demais.',olhe:'Exceções subindo a partir da 8ª pesagem.',foco:['acum']},
 {titulo:'float tem alcance, não precisão',cfg:{acum:2},texto:'Trocar para float parece resolver: o alcance vai a 10³⁸. Mas a mantissa tem 24 bits: perto de 2 bilhões, os valores representáveis vão de 128 em 128. Cada soma arredonda e o erro acumula.',olhe:'Erro no total crescendo aos poucos, sem nenhuma exceção.',foco:['acum']},
 {titulo:'O cast que trunca',cfg:{conv:1},texto:'1024.013 kg vezes 1000, em double, dá 1024012.9999999999. O cast (int) corta a parte fracionária: 1 g some. Math.round arredonda para o inteiro mais próximo.',olhe:'Conversão vermelha com “perdeu 1 g” nas pesagens 2, 7 e 12.',foco:['conv']},
 {titulo:'Ternário, null e unboxing',cfg:{tara:0},texto:'O lote 3305 não tem tara cadastrada: taras.get devolve null. O código até testa tara == null, mas não chega lá: num ternário com int e Integer, o resultado é int, e o null é desembrulhado ali mesmo.',olhe:'NPE na Tara e a pesagem some do total.',foco:['tara']},
 {titulo:'== entre Integer',cfg:{cmp:0},texto:'Pesagens seguidas do mesmo lote deveriam ir para o mesmo romaneio. Com lotes de 1203 em diante, cada Integer é um objeto novo e == compara referências: dá false para valores iguais.',olhe:'Romaneio vermelho e “Romaneio errado” subindo. Com lotes de 12 a 58 (cache), o mesmo código passa.',foco:['lote','cmp','cache']}],

contextoMais:[
 {tipo:'tabela',titulo:'Os 8 primitivos',head:['Tipo','Tamanho','Faixa','Padrão (campo)','Wrapper'],rows:PRIM,nota:'Valores padrão valem para campos e elementos de array; variável local precisa ser inicializada antes do uso. Na HotSpot, boolean[] usa 1 byte por elemento, mas a especificação não fixa isso.'},
 {tipo:'acordeao',titulo:'Promoção numérica e conversões',itens:[
  ['Promoção binária','<p>Antes de uma operação aritmética, os operandos são promovidos: se um é <code>double</code>, ambos viram double; senão, se um é <code>float</code>, float; senão, se um é <code>long</code>, long; senão, <b>ambos viram int</b>. Por isso <code>byte + byte</code> é int e <code>short s = s + 1;</code> não compila (<code>possible lossy conversion from int to short</code>).</p><p>A atribuição composta esconde um cast: <code>byte b = 10; b += 300;</code> compila e dá 54 (310 em 8 bits).</p>'],
  ['Alargamento que perde','<p>int → long, int → double e float → double são exatos. Já <b>int → float, long → float e long → double</b> são conversões implícitas que podem arredondar: <code>float f = 16_777_217;</code> guarda 16.777.216, e <code>(float) 123456789123456789L</code> volta como 123456790519087104.</p>'],
  ['Estreitamento','<p>Entre inteiros, o cast descarta os bits altos: <code>(byte) 200</code> é -56, <code>(byte) 128</code> é -128.</p><p>De double para int: trunca em direção a zero (<code>(int) 3.99</code> é 3, <code>(int) -3.99</code> é -3), satura nos limites (<code>(int) 1e10</code> é 2147483647) e <b>NaN vira 0</b>.</p>'],
  ['Precedência do cast','<p>O cast tem precedência maior que a multiplicação: <code>(int) kg * 1000</code> é <code>((int) kg) * 1000</code> e joga fora a fração antes da conta. Parênteses: <code>(int) (kg * 1000)</code>.</p>'],
  ['char é número','<p><code>char</code> é um inteiro sem sinal de 16 bits: uma <b>unidade UTF-16</b>, não um “caractere” no sentido humano. <code>\'A\' + 1</code> é o int 66; <code>(char) (\'A\' + 1)</code> é \'B\'; <code>\'a\' + \'b\'</code> é 195. Um emoji como 😀 (U+1F600) ocupa dois char (par substituto): <code>"😀".length()</code> é 2. Para caracteres completos, use <code>codePointAt</code>, <code>codePoints()</code> e <code>Character.toChars</code>.</p>']]},
 {tipo:'acordeao',titulo:'Ponto flutuante (IEEE 754)',itens:[
  ['Por que 0.1 + 0.2 ≠ 0.3','<p>double é binário: 0.1 não tem representação finita em base 2, como 1/3 não tem em base 10. <code>0.1 + 0.2</code> imprime <code>0.30000000000000004</code> e <code>0.1 + 0.2 == 0.3</code> é false. Compare com tolerância (<code>Math.abs(a - b) &lt; eps</code>) ou use <code>BigDecimal</code>/inteiros em unidades menores (centavos, gramas) quando o valor é decimal por natureza.</p>'],
  ['NaN (Not a Number)','<p>0.0/0.0, <code>Math.sqrt(-1)</code> e leituras inválidas viram NaN. <b>NaN não é igual a nada</b>: <code>Double.NaN == Double.NaN</code> é false, e qualquer <code>&lt;</code>, <code>&gt;</code> ou <code>==</code> com NaN é false. Teste com <code>Double.isNaN(x)</code>. Em contas, NaN contamina tudo; convertido para int, vira 0 em silêncio.</p>'],
  ['-0.0 e infinitos','<p>Existe zero negativo: <code>0.0 == -0.0</code> é true, mas <code>1 / -0.0</code> é <code>-Infinity</code>. <code>1.0 / 0</code> é Infinity, não exceção (só divisão <b>inteira</b> por zero lança ArithmeticException).</p>'],
  ['Double.compare e equals','<p><code>Double.compare</code> e <code>Double.equals</code> usam ordem total: NaN é igual a NaN e -0.0 é menor que 0.0. Logo <code>Double.valueOf(0.0).equals(-0.0)</code> é false, e <code>Double.valueOf(Double.NaN).equals(Double.NaN)</code> é true. É isso que faz NaN funcionar como chave de HashMap e em <code>sort</code>; com <code>==</code> o resultado seria o oposto.</p>']]},
 {tipo:'acordeao',titulo:'Wrappers e autoboxing',itens:[
  ['O que o compilador gera','<p><code>Integer x = 5;</code> compila para <code>Integer.valueOf(5)</code>; <code>int y = x;</code> e <code>x * 2</code> compilam para <code>x.intValue()</code>. Confira com <code>javap -c</code>: aparecem <code>invokestatic Integer.valueOf</code> e <code>invokevirtual Integer.intValue</code>.</p>'],
  ['Onde ele aparece escondido','<ul><li>Coleções e generics: <code>list.add(i)</code>, <code>map.get(k)</code> (que pode devolver null).</li><li>Ternário com int e Integer: o resultado é int, e o lado Integer é desembrulhado.</li><li><code>Integer == int</code>: desembrulha o Integer (NPE se null), compara valores.</li><li>Varargs de Object: <code>String.format("%d", n)</code>.</li><li><code>Long total; total += x</code>: desembrulha, soma e cria um Long novo a cada volta.</li></ul>'],
  ['Cache de valueOf','<p>O Javadoc de <code>Integer.valueOf</code> garante o cache de -128 a 127 (e permite cachear mais). A JLS (5.1.7) exige o mesmo objeto para o boxing de <b>constantes</b> nessa faixa, de char até \\u007f e de boolean. No OpenJDK, Long, Short e Byte também cacheiam -128 a 127, Character de 0 a 127, Boolean tem só TRUE e FALSE; Float e Double não têm cache. No Integer da HotSpot, o limite superior pode ser aumentado com <code>-XX:AutoBoxCacheMax=&lt;n&gt;</code> (conferido no JDK 21; não afeta Long).</p>'],
  ['Armadilha do remove','<p>Em <code>List&lt;Integer&gt;</code>, <code>list.remove(1)</code> remove o <b>índice</b> 1 (sobrecarga com int); <code>list.remove(Integer.valueOf(1))</code> remove o <b>valor</b> 1.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['<code>int</code>','Contadores e índices com limite claro, bem abaixo de 2,1 bilhões.','Somas que crescem com o tempo (acumulados, timestamps em ms, IDs globais).','Mais compacto e o padrão de arrays e índices; overflow silencioso.'],
   ['<code>long</code>','Acumulados, somas de volume, epoch em ms/ns, IDs.','Arrays enormes de valores pequenos em que a memória pesa.','Dobra o espaço por valor; o limite fica em 9,2 × 10¹⁸, longe na prática, mas ainda existe.'],
   ['<code>Math.addExact</code> / <code>multiplyExact</code> / <code>toIntExact</code>','Quando overflow é bug e você quer falhar alto, perto da causa.','Quando o código precisa continuar e a exceção não tem tratamento.','Uma verificação por operação; troca dado corrompido por exceção.'],
   ['<code>double</code> / <code>float</code>','Grandezas físicas medidas, estatística, gráficos: erro relativo pequeno é aceitável.','Dinheiro, quantidades que precisam fechar ao centavo/grama, chaves e igualdade exata.','Alcance enorme e operações rápidas; resultado aproximado. float acumula erro muito antes de double.'],
   ['Inteiro em unidade menor (centavos, gramas) ou <code>BigDecimal</code>','Valores decimais que precisam ser exatos.','Cálculo científico em volume (BigDecimal é bem mais lento e aloca).','Exatidão; exige definir escala e arredondamento.'],
   ['<code>Integer</code>, <code>Long</code> (wrappers)','Coleções e generics, campo que pode estar ausente (null), APIs que exigem objeto.','Laços quentes, acumuladores, arrays grandes de números.','Permite null e uso em generics; aloca fora do cache, pode lançar NPE no unboxing, == compara referência.'],
   ['<code>int[]</code>, <code>long[]</code>, <code>IntStream</code>/<code>LongStream</code>','Muitos números processados em lote.','Quando o código fica ilegível por evitar uma coleção pequena.','Sem boxing; API menos rica que List/Map. Bibliotecas de coleções primitivas (ex.: fastutil, Eclipse Collections) são outra opção, com dependência extra.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Overflow silencioso','<p><b>Como acontece:</b> soma, multiplicação ou incremento passa do limite e o valor dá a volta. <code>Math.abs(Integer.MIN_VALUE)</code> continua negativo e <code>Integer.MIN_VALUE / -1</code> é MIN_VALUE. <b>Detecção:</b> valores negativos onde não podia, totais que caem; teste com valores perto do limite. <b>Recuperação:</b> dado já gravado errado precisa ser recalculado da origem; trocar para long só protege daqui para frente.</p>'],
   ['NaN contaminando dados','<p>Uma leitura inválida vira NaN, passa por uma validação com <code>==</code>, e no cast para int vira 0 em silêncio. <b>Detecção:</b> contar NaN na fronteira; métricas com zero suspeito. <b>Mitigação:</b> validar com <code>Double.isNaN</code>/<code>Double.isFinite</code> ao receber o dado.</p>'],
   ['NPE de unboxing','<p>A linha do erro não tem nenhum <code>.</code> visível. Desde o JDK 15 (helpful NullPointerExceptions, JEP 358) a mensagem diz <code>Cannot invoke "java.lang.Integer.intValue()"</code>: isso indica unboxing. <b>Mitigação:</b> não misturar int e Integer em ternário, <code>getOrDefault</code>, primitivos quando null não tem significado.</p>'],
   ['Custo de boxing','<p><code>Long soma = 0L; for (...) soma += i;</code> cria um objeto por volta (fora de -128..127). Num microteste ingênuo é visivelmente mais lento que com <code>long</code> e gera coletas de GC. O JIT às vezes elimina o boxing por análise de escape, às vezes não: meça com JMH e um profiler de alocação, não com palpite.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual tipo ou técnica preserva o resultado?',itens:[
   ['Acumulado anual de gramas de um armazém.','<code>long</code>','Cresce sem limite claro; int estoura em cerca de 2.147 t.'],
   ['Índice num array de 500 posições.','<code>int</code>','Faixa pequena e conhecida; índices de array são int.'],
   ['Temperatura média de sensores para um gráfico.','<code>double</code>','Medida física; erro relativo minúsculo é aceitável.'],
   ['Preço de produto e total de pedido.','Centavos em <code>long</code> ou <code>BigDecimal</code>','Precisa fechar ao centavo; double arredonda em binário.'],
   ['Desconto opcional que pode não existir.','<code>Integer</code> (ou <code>OptionalInt</code>), tratando ausência explicitamente','null significa “não informado”; nunca desembrulhe sem testar.'],
   ['Somar 50 milhões de leituras inteiras.','<code>long</code> local ou <code>LongStream.sum()</code>','Long no laço cria milhões de objetos à toa.'],
   ['Conferir se dois códigos de lote (Integer) são iguais.','<code>equals</code> / <code>Objects.equals</code>','== compara referência; só “funciona” dentro do cache.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['int × Integer','int é valor, nunca null. Integer é objeto (referência), pode ser null, e == compara referência.'],
  ['Alargar × não perder','int → float e long → float/double são implícitos e podem arredondar.'],
  ['float × double','Mesma regra IEEE 754, precisões diferentes: float tem 24 bits de mantissa, double 53.'],
  ['== × Double.compare','== segue IEEE 754 (NaN ≠ NaN, 0.0 == -0.0); compare/equals seguem ordem total (o contrário nos dois casos).'],
  ['char × caractere','char é uma unidade UTF-16; um emoji são dois char.']]}],

passosCfg:{},
passos:[
 {titulo:'Do double ao int: conversões',passos:[
  {t:'Promoção',d:'Em aritmética, byte, short e char viram int antes da conta.',code:'byte a = 10, b = 20;\nint soma = a + b;          // a + b é int\nbyte c = a + b;            // não compila\n→ error: incompatible types: possible lossy conversion from int to byte'},
  {t:'Cast antes da conta',d:'O cast tem precedência maior que *. A fração some antes da multiplicação.',code:'double kg = 1024.013;\nint g = (int) kg * 1000;   // 1024 * 1000 = 1024000',cfg:{conv:0},foco:['conv'],tipo:'fail'},
  {t:'Truncamento',d:'1024.013 não é exato em binário; vezes 1000 fica um pouco abaixo de 1024013, e o cast corta.',code:'System.out.println(1024.013 * 1000);       // 1024012.9999999999\nSystem.out.println((int) (1024.013 * 1000)); // 1024012',cfg:{conv:1},foco:['conv'],tipo:'fail'},
  {t:'Arredondar e checar',d:'Math.round(double) devolve long; Math.toIntExact lança exceção se não couber em int.',code:'+ int g = Math.toIntExact(Math.round(kg * 1000));   // 1024013',cfg:{conv:2},foco:['conv'],caminho:['valida','conv','tara']},
  {t:'Estreitamento de inteiros',d:'Cast entre inteiros descarta os bits altos.',code:'System.out.println((byte) 200);   // -56\nSystem.out.println((int) 1e10);   // 2147483647 (satura)\nSystem.out.println((int) Double.NaN); // 0'}]},
 {titulo:'Somar sem estourar',passos:[
  {t:'int dá a volta',d:'Sem exceção: MAX_VALUE + 1 é MIN_VALUE.',code:'System.out.println(Integer.MAX_VALUE + 1);   // -2147483648',cfg:{acum:0},foco:['acum'],tipo:'fail'},
  {t:'Falhar alto',d:'As variantes Exact lançam ArithmeticException.',code:'total = Math.addExact(total, liquido);\n→ java.lang.ArithmeticException: integer overflow',cfg:{acum:1},foco:['acum']},
  {t:'float não salva',d:'Alcance grande, precisão pequena.',code:'float f = 16_777_217;          // vira 16777216\nfloat total = 2_140_000_000f;  // passo de 128 entre vizinhos',cfg:{acum:2},foco:['acum'],tipo:'fail'},
  {t:'long',d:'Tipo do tamanho do problema.',code:'+ static long total = 2_140_000_000L;',cfg:{acum:4},foco:['acum'],caminho:['conv','tara','acum']}]},
 {titulo:'Wrappers: onde o boxing se esconde',passos:[
  {t:'Ternário com tipos mistos',d:'int e Integer no mesmo ternário: o tipo do resultado é int.',code:'Integer tara = zerada ? SEM_TARA : taras.get(lote);   // get devolve null\n→ NullPointerException: Cannot invoke "java.lang.Integer.intValue()"\n  because the return value of "java.util.Map.get(Object)" is null',cfg:{tara:0},foco:['tara'],tipo:'fail'},
  {t:'Corrigir',d:'Mantenha o ternário todo em Integer, ou resolva a ausência antes.',code:'+ int tara = zerada ? SEM_TARA : taras.getOrDefault(lote, SEM_TARA);',cfg:{tara:2},foco:['tara']},
  {t:'== e o cache',d:'Fora de -128..127, cada boxing cria um objeto novo.',code:'Integer a = 127, b = 127;   a == b   // true (cache)\nInteger p = 1203, q = 1203; p == q   // false\np.equals(q)                          // true',cfg:{cmp:0},foco:['lote','cmp','cache'],caminho:['bal','lote','cmp','grupos'],tipo:'fail'},
  {t:'Long no laço',d:'Cada += desembrulha, soma e cria outro Long.',code:'Long total = 0L;\nfor (int i = 0; i < n; i++) total += i;   // n objetos Long\n+ long total = 0L;                        // nenhum objeto\n+ long t = IntStream.range(0, n).asLongStream().sum();',cfg:{acum:3},foco:['acum','heap'],caminho:['tara','acum','heap']}]}],

cenarios:[
 Q('Acumulado em <code>int</code>, começando em 2.140.000.000 g. O que acontece quando a soma passar de 2.147.483.647?',['ArithmeticException','O valor dá a volta e fica negativo, em silêncio','Satura em 2.147.483.647','A JVM promove para long'],1,'Aritmética de int é módulo 2³²: sem exceção, sem aviso. Só as variantes Math.*Exact lançam exceção.',{titulo:'O int estoura',situacao:'Acumulado anual em int.',skill:'overflow',setup:{acum:0},rotulo:'int',ate:P=>(P.c.erro||0)>0,tempo:12,resultado:P=>`Acumulado: ${fmt(P.s.total)} g. Erro: ${fmt(P.c.erro||0)} g. Exceções: ${P.c.exc||0}.`,erros:['Achar que Java lança exceção em overflow de inteiro.','Achar que “nunca vai chegar lá”: acumulados crescem.']}),
 Q('Trocamos o int por <code>float</code>, que vai até 3,4 × 10³⁸. O total fica certo?',['Sim, cabe com folga','Não: cada soma arredonda e o erro acumula','Só erra depois de 10³⁸'],1,'float tem 24 bits de mantissa. Perto de 2,1 × 10⁹ os valores representáveis vão de 128 em 128 (e de 256 em 256 acima de 2³¹).',{titulo:'float tem alcance, não precisão',situacao:'Acumulador float.',skill:'ieee',setup:{acum:2},rotulo:'float',ate:P=>(P.c.erro||0)>0&&P.s.k>=4,tempo:10,resultado:P=>`Erro acumulado: ${fmt(P.c.erro||0)} g, sem exceção nenhuma.`,erros:['Confundir alcance (expoente) com precisão (mantissa).']}),
 Q('A validação é <code>if (kg == Double.NaN) return;</code>. A balança manda NaN. O que entra no total?',['Nada: a leitura é descartada','A tara, como peso negativo: NaN passa e vira 0 g','NaN, e o total vira NaN'],1,'NaN == NaN é false, então a guarda nunca dispara. (int) NaN é 0; menos a tara de 22.500 g, entra -22.500 g.',{titulo:'NaN que vira peso',situacao:'Validação com ==.',skill:'ieee',setup:{valida:0},rotulo:'== NaN',ate:P=>(P.c.fant||0)>=1,tempo:12,resultado:P=>`Pesagens fantasma: ${P.c.fant||0}. Erro no total: ${fmt(P.c.erro||0)} g.`,erros:['Testar NaN com ==.','Achar que cast de NaN lança exceção.']}),
 Q('Lote 3305 sem tara: <code>Integer tara = zerada ? SEM_TARA : taras.get(lote);</code> e depois <code>tara == null ? 0 : tara</code>. O que acontece?',['Tara 0: o teste de null resolve','NullPointerException na linha do ternário','Tara null gravada'],1,'SEM_TARA é int, taras.get é Integer: o ternário tem tipo int e desembrulha o null antes de chegar à atribuição.',{titulo:'Ternário e null',situacao:'Tipos mistos no ternário.',skill:'unboxing',setup:{tara:0},rotulo:'ternário',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`Exceções: ${P.c.exc||0}. Erro no total: ${fmt(P.c.erro||0)} g (pesagem perdida).`,erros:['Achar que o tipo do ternário é o da variável que recebe.','Procurar um “.” na linha da NPE e não achar.']}),
 Q('Em desenvolvimento os lotes iam de 12 a 58 e o <code>==</code> entre Integer passou nos testes. Em produção, lotes de 1203 em diante. E agora?',['Continua certo','Pesagens do mesmo lote caem em romaneios diferentes','Não compila'],1,'Integer.valueOf reaproveita objetos só de -128 a 127. Fora disso, dois boxings do mesmo valor são objetos distintos e == dá false.',{titulo:'Cache esconde o bug',situacao:'== entre Integer.',skill:'cache',antes:{cmp:0,lotes:0},setup:{cmp:0,lotes:1},rotulo:'lotes grandes',ate:P=>(P.c.grp||0)>=2,tempo:12,resultado:P=>`Romaneios errados: ${P.c.grp||0}.`,erros:['Confiar em teste com números pequenos.']}),
 Q('Alguém “resolve” com <code>-XX:AutoBoxCacheMax=20000</code>. Os romaneios ficam certos?',['Sim, e é a correção adequada','Sim para estes lotes, mas o bug continua no código','Não muda nada'],1,'A flag aumenta o cache de Integer: lotes até 20000 passam a ser o mesmo objeto. Lote 20001, um Long, ou outra JVM sem a flag, e o bug volta.',{titulo:'A flag que mascara',situacao:'== com cache ampliado.',skill:'cache',setup:{cmp:0,cache:true},rotulo:'cache ampliado',tempo:12,resultado:P=>`Romaneios errados: ${P.c.grp||0}. O código ainda usa ==.`,erros:['Tratar configuração de JVM como correção de lógica.']}),
 Q('Acumulador <code>Long total</code> (wrapper). O total fica certo? Qual o custo?',['Certo e sem custo','Certo, mas cria um Long novo por pesagem','Errado: Long estoura'],1,'total += x vira Long.valueOf(total.longValue() + x). Fora de -128..127, é um objeto novo a cada volta.',{titulo:'Long no laço',situacao:'Wrapper como acumulador.',skill:'custo',setup:{acum:3},rotulo:'Long',ate:P=>(P.c.box||0)>=6,tempo:10,resultado:P=>`Erro no total: ${fmt(P.c.erro||0)} g. Objetos Long criados: ${P.c.box||0}.`,erros:['Achar que autoboxing é gratuito.']}),
 Q('Conversão <code>(int) kg * 1000</code>. Quanto se perde numa pesagem de 1250,005 kg?',['Nada','5 g','Até 999 g: a fração some antes da multiplicação'],2,'O cast se aplica a kg (1250), depois multiplica: 1.250.000 g.',{titulo:'Precedência do cast',situacao:'Cast sem parênteses.',skill:'conversoes',setup:{conv:0},rotulo:'cast',ate:P=>(P.c.erro||0)>0,tempo:8,resultado:P=>`Erro no total: ${fmt(P.c.erro||0)} g.`,erros:['Ler (int) kg * 1000 como (int) (kg * 1000).']})],

skills:[
 {id:'conversoes',nome:'Promoção e casts com perda',curto:'Conversões',
  main:Q('Conversão <code>(int) (kg * 1000)</code>. A pesagem de 1024,013 kg vira quantos gramas?',['1.024.013','1.024.012','1.024.000'],1,'1024.013 * 1000 em double é 1024012.9999999999; o cast trunca.',{setup:{conv:1},rotulo:'truncando',ate:P=>P.s.k>=3,tempo:6,resultado:P=>`Erro no total: ${fmt(P.c.erro||0)} g.`}),
  nar:Q('O cast de double para int faz o quê com a parte fracionária?',['Arredonda para o mais próximo','Descarta (trunca em direção a zero)','Lança exceção se houver'],1,'(int) 3.99 é 3; (int) -3.99 é -3.'),
  devil:Q('Conversão de long para float é de alargamento, então não perde nada. Certo?',['Certo','Não: alargamento garante a faixa, não os dígitos; float tem 24 bits de mantissa','Só perde se o long for negativo'],1,'(float) 123456789123456789L volta como 123456790519087104.'),
  explica:'Em aritmética, byte/short/char viram <b>int</b>; havendo long, float ou double, tudo sobe para o maior. Cast de double para int <b>trunca</b>, satura nos limites e transforma NaN em 0. Cast tem precedência maior que <code>*</code>. Para arredondar: <code>Math.round</code> (devolve long) e <code>Math.toIntExact</code> para estreitar com checagem.',
  reteste:Q('Qual o resultado de <code>\'A\' + 1</code>?',['"A1"','66 (int)','\'B\' (char)'],1,'char é número (unidade UTF-16) e é promovido a int. Para \'B\', faça o cast: (char) (\'A\' + 1).'),
  tarefa:{texto:'Converta kg para gramas sem perder <b>nenhum grama</b> em <b>12 pesagens seguidas</b> (inclui 1024,013 kg e 1024,149 kg).',setup:{conv:0},check:P=>P.s.seq.conv>=12,dica:'O problema não é só o parêntese: depois dele, o double ainda fica um tiquinho abaixo do inteiro.',ok:'Math.round arredonda para o inteiro mais próximo e toIntExact estreita com checagem: cada grama medido entra no total.'}},
 {id:'overflow',nome:'Overflow e Math.*Exact',curto:'Overflow',
  main:Q('Acumulado em int a 7,5 t do limite. Depois de algumas pesagens, o que mostra o Acumulador?',['Exceção','Um valor negativo','2.147.483.647'],1,'Overflow de int dá a volta (módulo 2³²) sem aviso.',{setup:{acum:0},rotulo:'int',ate:P=>P.s.total<0,tempo:12,resultado:P=>`Acumulado: ${fmt(P.s.total)} g.`}),
  nar:Q('O que acontece em Java com <code>Integer.MAX_VALUE + 1</code>?',['ArithmeticException','Vale Integer.MIN_VALUE','Vira long'],1,'-2147483648.'),
  devil:Q('Math.addExact resolve o problema do acumulado. Certo?',['Certo','Não: ele detecta e lança exceção; a pesagem continua sem entrar. A correção é um tipo que comporte o valor','Certo, desde que o catch ignore a exceção'],1,'addExact troca corrupção silenciosa por falha alta. É ótimo como guarda, não como tipo.'),
  explica:'Inteiros em Java são complemento de dois com aritmética <b>módulo 2ⁿ</b>: passou do limite, dá a volta. Nenhuma exceção (exceto divisão inteira por zero). <code>Math.addExact</code>, <code>multiplyExact</code>, <code>incrementExact</code>, <code>toIntExact</code> lançam ArithmeticException. Escolha o tipo pelo crescimento do valor: acumulados vão em <b>long</b>.',
  reteste:Q('Qual destas expressões é negativa?',['Math.abs(-5)','Math.abs(Integer.MIN_VALUE)','Integer.MAX_VALUE / 2'],1,'O oposto de MIN_VALUE não cabe em int; Math.absExact (JDK 15+) lança exceção.'),
  tarefa:{texto:'O acumulado precisa <b>passar de 2.147.483.647 g</b> e continuar exato ao grama, sem exceções, por <b>12 pesagens seguidas</b>.',setup:{acum:0},check:P=>P.s.seq.acum>=12&&P.s.ref>IMAX&&!P.s.last.arith,dica:'Detectar o estouro não basta: o valor precisa caber.',ok:'long comporta o acumulado com folga; a soma continua exata depois do limite do int.'}},
 {id:'ieee',nome:'float, double e IEEE 754',curto:'IEEE 754',
  main:Q('Validação <code>kg == Double.NaN</code>. A leitura NaN é descartada?',['Sim','Não: NaN não é igual a nada, nem a NaN','Só se o JIT otimizar a comparação'],1,'A guarda nunca dispara.',{setup:{valida:0},rotulo:'== NaN',ate:P=>(P.c.fant||0)>=1,tempo:10,resultado:P=>`NaN como peso: ${P.c.fant||0}.`}),
  nar:Q('Quanto vale <code>(int) Double.NaN</code>?',['Lança exceção','0','Integer.MIN_VALUE'],1,'Regra de estreitamento da JLS: NaN vira 0.'),
  devil:Q('Double.compare e == dão sempre o mesmo resultado para doubles. Certo?',['Certo','Não: compare trata NaN como igual a NaN e -0.0 como menor que 0.0','Só diferem para float, não para double'],1,'== segue IEEE 754; compare/equals seguem uma ordem total.'),
  explica:'double e float são <b>binários e aproximados</b>: 0.1 + 0.2 é 0.30000000000000004. <b>NaN ≠ NaN</b>: teste com <code>Double.isNaN</code> (ou <code>Double.isFinite</code>, que também barra infinitos). Existe -0.0 (igual a 0.0 por ==, diferente por compare). float tem 24 bits de mantissa: perto de bilhões, perde unidades.',
  reteste:Q('O que imprime <code>System.out.println(0.1 + 0.2 == 0.3)</code>?',['true','false','Não compila'],1,'A soma é 0.30000000000000004.'),
  tarefa:{texto:'Passe por <b>12 pesagens seguidas</b> (uma delas é NaN) sem nenhuma leitura inválida entrar como peso.',setup:{valida:0},check:P=>P.s.seq.semFant>=12&&P.s.nanDesc>=1,dica:'Qual comparação é verdadeira para NaN?',ok:'Double.isNaN detecta a leitura inválida na fronteira, antes do cast transformá-la em 0.'}},
 {id:'unboxing',nome:'Autoboxing escondido e NPE',curto:'Unboxing',
  main:Q('O lote sem tara chega. O teste <code>tara == null ? 0 : tara</code> protege?',['Sim','Não: o NPE acontece antes, no ternário que mistura int e Integer','Não: o NPE acontece na subtração'],1,'O tipo do ternário é int; o null é desembrulhado nele.',{setup:{tara:0},rotulo:'ternário',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`Exceções: ${P.c.exc||0}.`}),
  nar:Q('Qual o tipo de <code>flag ? 0 : mapa.get(k)</code>, com mapa Map&lt;Integer, Integer&gt;?',['Integer','int','Object'],1,'Um operando int e outro Integer: o ternário é numérico e o tipo é int.'),
  devil:Q('NPE sempre aparece numa linha com um ponto, tipo <code>obj.metodo()</code>. Se não há ponto, não é null. Certo?',['Certo','Não: o unboxing gera intValue() escondido','Certo, exceto em lambdas'],1,'A mensagem “Cannot invoke java.lang.Integer.intValue()” denuncia o unboxing.'),
  explica:'O compilador insere <code>valueOf</code> (boxing) e <code>intValue</code> (unboxing). Lugares escondidos: <b>ternário com int e Integer</b> (o resultado é int), <code>Integer == int</code>, <code>map.get</code> usado como número, <code>Long += x</code>. Correção: deixe o ternário todo em Integer (<code>Integer.valueOf(SEM_TARA)</code>), ou trate a ausência antes (<code>getOrDefault</code>).',
  reteste:Q('<code>Integer n = null; if (n == 0) ...</code> faz o quê?',['Compara referência e dá false','Lança NullPointerException','Não compila'],1,'Integer == int desembrulha o Integer.'),
  tarefa:{texto:'Processe <b>12 pesagens seguidas</b>, incluindo o lote sem tara cadastrada, <b>sem nenhuma exceção</b>.',setup:{tara:0},check:P=>P.s.seq.semNpe>=12&&P.s.semTaraOk>=1,dica:'Olhe o tipo de cada lado do ternário.',ok:'Sem int misturado com Integer, o null chega até o tratamento de ausência e a tara vale 0.'}},
 {id:'cache',nome:'Cache de Integer e ==',curto:'Cache e ==',
  main:Q('Lotes de 1203 a 5807, comparação com ==. Pesagens seguidas do mesmo lote vão para o mesmo romaneio?',['Sim','Não: == compara objetos e eles são diferentes','Só na primeira pesagem do lote'],1,'Fora de -128..127, cada boxing é um objeto novo.',{setup:{cmp:0},rotulo:'==',ate:P=>(P.c.grp||0)>=1,tempo:10,resultado:P=>`Romaneios errados: ${P.c.grp||0}.`}),
  nar:Q('Entre dois Integer, <code>==</code> compara…',['os valores','as referências (se é o mesmo objeto)','os hashCode'],1,'Integer é objeto.'),
  devil:Q('Com <code>-XX:AutoBoxCacheMax=20000</code> o == funciona, então está resolvido. Certo?',['Certo','Não: depende de flag e da faixa; Long não é afetado; o código continua errado','Certo, mas só no Java 8'],1,'Corrija a comparação, não a JVM.'),
  explica:'<code>Integer.valueOf</code> devolve o mesmo objeto para -128..127 (garantido pelo Javadoc). Fora disso, objetos distintos: <code>==</code> dá false para valores iguais. O cache do Integer pode ser ampliado por flag, o que só esconde o bug. Use <code>equals</code> ou <code>Objects.equals</code> (que trata null).',
  reteste:Q('<code>Long a = 127L, b = 127L; a == b</code>?',['true','false','Não compila'],0,'Long também tem cache de -128 a 127. Com 128L seria false.'),
  tarefa:{texto:'Com lotes de 1203 em diante e <b>sem mexer em flag da JVM</b>, acerte o romaneio em <b>12 pesagens seguidas</b>.',setup:{cmp:0},restricao:c=>c.lotes===1&&!c.cache,check:P=>P.s.seq.grp>=12,dica:'O que você quer comparar: identidade ou valor?',ok:'equals compara o valor do lote, com ou sem cache.'}},
 {id:'custo',nome:'Custo do boxing e coleções de primitivos',curto:'Custo',
  main:Q('Acumulador <code>Long total</code>. Quantos objetos Long são criados em 12 pesagens?',['Nenhum','Cerca de um por pesagem','Um só, reaproveitado'],1,'total += x desembrulha, soma e encaixota um Long novo (fora do cache).',{setup:{acum:3},rotulo:'Long',ate:P=>(P.c.box||0)>=8,tempo:12,resultado:P=>`Long criados: ${P.c.box||0}.`}),
  nar:Q('Qual destes evita boxing ao somar uma lista de números?',['list.stream().reduce(0L, Long::sum)','list.stream().mapToLong(Long::longValue).sum()','list.stream().collect(Collectors.toList())'],1,'reduce com Long trabalha com objetos; mapToLong passa para LongStream.'),
  devil:Q('O JIT sempre elimina o boxing, então tanto faz Long ou long. Certo?',['Certo','Não: às vezes elimina (análise de escape), às vezes não; meça','Certo, só no modo interpretado é que custa'],1,'Não conte com otimização que você não mediu.'),
  explica:'Wrapper fora do cache é <b>alocação no heap</b> + indireção + trabalho para o GC. Em laço quente, use <code>long</code>/<code>int</code> locais, arrays de primitivos e <code>IntStream</code>/<code>LongStream</code>. Generics do Java não aceitam primitivos (<code>List&lt;int&gt;</code> não compila); para coleções grandes de números, arrays ou bibliotecas de coleções primitivas.',
  reteste:Q('Por que <code>List&lt;int&gt;</code> não compila?',['Porque int é pequeno demais','Porque argumentos de tipo genérico precisam ser tipos de referência','Porque List só guarda String'],1,'Daí List&lt;Integer&gt; e o boxing.'),
  tarefa:{texto:'Some <b>12 pesagens seguidas</b> passando do limite do int, com total exato e <b>nenhum Long criado</b>.',setup:{acum:3},check:P=>P.s.seq.semBox>=12&&P.s.seq.acum>=12&&P.s.ref>IMAX,dica:'O total precisa caber, e não precisa ser objeto.',ok:'long primitivo: mesmo resultado do Long, sem uma alocação por soma.'}}],

diagnostico:[
 Q('<code>(int) 3.99</code> vale…',['4','3','Erro de compilação','Não sei'],1,'',{skill:'conversoes'}),
 Q('<code>Integer.MAX_VALUE + 1</code> em Java…',['Lança ArithmeticException','Vira Integer.MIN_VALUE','Vira long','Não sei'],1,'',{skill:'overflow'}),
 Q('<code>Double.NaN == Double.NaN</code> é…',['true','false','Exceção','Não sei'],1,'',{skill:'ieee'}),
 Q('<code>Integer a = 1000, b = 1000; a == b</code> é…',['true','false','Não compila','Não sei'],1,'',{skill:'cache'}),
 Q('<code>Integer t = flag ? 0 : map.get(k);</code> com get devolvendo null e flag false…',['t fica null','NullPointerException','t fica 0','Não sei'],1,'',{skill:'unboxing'})],

final:{pergunta:Q('Palco: int, cast sem parênteses, == NaN, ternário misto e == entre Integer, com lotes grandes. Qual a ordem de correção que preserva o acumulado?',['Ampliar o cache e somar em double','Corrigir tipos e comparações no código (long, round, isNaN, sem ternário misto, equals) e depois reprocessar o total','Envolver tudo num try/catch'],1,'Os erros são de tipo e comparação; nenhuma flag ou catch devolve os gramas perdidos. Depois de corrigir, o total do ano precisa ser recalculado.',{setup:{acum:0,conv:0,valida:0,tara:0,cmp:0},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Com lotes de 1203 em diante e <b>sem flag de cache</b>: <b>12 pesagens seguidas certas</b> (total exato passando do limite do int, sem NaN como peso, sem exceção, romaneio certo) e <b>nenhum Long criado</b>.',setup:{acum:0,conv:0,valida:0,tara:0,cmp:0},restricao:c=>c.lotes===1&&!c.cache,
  check:P=>P.s.seq.ok>=12&&P.s.seq.semBox>=12&&P.s.ref>IMAX,dica:'Cinco linhas do Pesagem.java. Um total já corrompido não se conserta sozinho: depois de corrigir, reinicie o palco.',ok:'Tipos do tamanho do dado, conversão com arredondamento, NaN barrado na fronteira, sem unboxing de null e comparação por valor.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · Ranking que embaralha',partes:[['Cenário.','Um comparador de pontuação faz <code>return a.pontos() - b.pontos();</code> com int. Com pontuações muito negativas e muito positivas, a ordem sai errada.'],['Causa.','A subtração estoura e troca o sinal. Use <code>Integer.compare(a.pontos(), b.pontos())</code> ou <code>Comparator.comparingInt</code>.','mid']]},
  {q:'Caso 2 · Cache que “some” com itens',partes:[['Cenário.','Um <code>Map&lt;Long, Item&gt;</code> recebe <code>get(id)</code> com <code>id</code> int, e nunca acha nada.'],['Causa.','get recebe Object: o int vira Integer, e Integer.equals(Long) é false. Converta a chave: <code>get((long) id)</code>.','mid']]},
  {q:'Caso 3 · Média que vira NaN',partes:[['Cenário.','Painel de temperatura média mostra NaN o dia todo depois de um sensor reiniciar.'],['Causa.','Um 0.0/0.0 entrou na soma, e NaN contamina toda conta. Validar com <code>Double.isFinite</code> na entrada e contar leituras descartadas.','mid']]},
  {q:'Caso 4 · Truncar texto no meio de um emoji',partes:[['Cenário.','Um resumo usa <code>texto.substring(0, 80)</code> e às vezes termina com um caractere quebrado.'],['Causa.','substring conta unidades UTF-16 (char); um emoji usa duas. Corte por code point (<code>texto.offsetByCodePoints(0, 80)</code>), sabendo que ainda pode dividir sequências compostas.','mid']]}]}]},
 {tipo:'acordeao',titulo:'Glossário',itens:[
  ['Promoção numérica','Conversão automática dos operandos para um tipo comum (no mínimo int) antes da operação.'],
  ['Conversão de estreitamento','Para um tipo menor; exige cast explícito e pode perder bits, sinal ou fração.'],
  ['Boxing / unboxing','Conversão automática entre primitivo e wrapper via valueOf / xxxValue.'],
  ['NaN (Not a Number)','“Not a Number”: valor IEEE 754 para resultado indefinido; diferente de tudo por ==.'],
  ['Unidade UTF-16','16 bits; um char. Caracteres fora do plano básico usam duas (par substituto).']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','8 primitivos · faixas · literais · valores padrão · char como número'],['Dependentes','promoção numérica · casts · overflow · Math.*Exact · IEEE 754 (NaN, -0.0) · wrappers'],['Avançados','autoboxing escondido · cache de valueOf · custo de alocação · streams e arrays de primitivos']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Dinheiro e ledger” (BigDecimal, centavos e arredondamento)','Lab “Java moderno” (records e pattern matching)','Lab “Performance engineering” (medir alocação e JIT com JMH)']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html">JLS 21 · Cap. 4: tipos e valores</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-5.html">JLS 21 · Cap. 5: conversões e promoções (5.1.3, 5.1.7, 5.6)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html">Javadoc · java.lang.Math (addExact, toIntExact)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Double.html">Javadoc · java.lang.Double (compare, equals, isNaN)</a>','<a href="https://openjdk.org/jeps/358">JEP 358 · Helpful NullPointerExceptions</a>']}]
};
})();
